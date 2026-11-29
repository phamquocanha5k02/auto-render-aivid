import type { IdempotencyTracker } from "@/api/idempotency";
import { type Job, retryJob } from "@/api/jobs";
import { describeCreateJobError } from "@/lib/create-job-flow";
import { applyIncomingJob } from "@/lib/job-state";

const DEFAULT_EXPIRY_SAFETY_SKEW_MS = 15_000;

export function mergeCursorJobPages(
  existing: readonly Job[],
  incoming: readonly Job[],
): Job[] {
  const byId = new Map<string, Job>();
  for (const item of existing) {
    byId.set(item.id, item);
  }
  for (const item of incoming) {
    const prev = byId.get(item.id);
    if (prev) {
      byId.set(item.id, applyIncomingJob(prev, item));
    } else {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values());
}

export function upsertJobInList(
  items: readonly Job[],
  incoming: Job,
): Job[] {
  const idx = items.findIndex((item) => item.id === incoming.id);
  if (idx === -1) {
    return [...items];
  }
  const current = items[idx]!;
  const resolved = applyIncomingJob(current, incoming);
  if (resolved === current) {
    return [...items];
  }
  const copy = [...items];
  copy[idx] = resolved;
  return copy;
}

export function isOutputUrlExpired(
  expiresAt: string | null,
  nowMs = Date.now(),
  safetySkewMs = DEFAULT_EXPIRY_SAFETY_SKEW_MS,
): boolean {
  if (!expiresAt) return true;
  const targetMs = Date.parse(expiresAt);
  if (Number.isNaN(targetMs)) return true;
  return targetMs - safetySkewMs <= nowMs;
}

export function shouldRefreshCompletedOutputUrl(
  job: Job,
  nowMs = Date.now(),
): boolean {
  if (job.status !== "completed") {
    return false;
  }
  if (!job.output_url) {
    return true;
  }
  return isOutputUrlExpired(job.output_url_expires_at, nowMs);
}

/**
 * Merges a fresh GET /api/v1/jobs/{job_id} response into client state:
 * - Rejects stale reads where fetched.version < current.version.
 * - Accepts newer state when fetched.version > current.version.
 * - Adopts refreshed presigned output_url & output_url_expires_at when both
 *   snapshots are at the same completed version.
 */
export function mergeRefreshedJobRead(
  current: Job | null,
  fetched: Job,
): Job {
  if (!current || current.id !== fetched.id) {
    return fetched;
  }
  if (fetched.version < current.version) {
    return current;
  }
  if (fetched.version > current.version) {
    return fetched;
  }
  if (
    current.status === "completed" &&
    fetched.status === "completed" &&
    fetched.output_url
  ) {
    if (
      fetched.output_url !== current.output_url ||
      fetched.output_url_expires_at !== current.output_url_expires_at
    ) {
      return {
        ...current,
        output_url: fetched.output_url,
        output_url_expires_at: fetched.output_url_expires_at,
      };
    }
  }
  return current;
}

export async function retryJobWithIdempotency(
  jobId: string,
  tracker: IdempotencyTracker,
): Promise<Job> {
  const key = tracker.getOrCreateKey({ action: "retry", jobId });
  try {
    const created = await retryJob(jobId, key);
    tracker.clear();
    return created;
  } catch (err) {
    const info = describeCreateJobError(err);
    if (!info.preserveIdempotencyKey) {
      tracker.clear();
    }
    throw err;
  }
}

const SAFE_ERROR_CODE_DESCRIPTIONS: Readonly<Record<string, string>> = {
  provider_timeout:
    "Engine dựng hình phản hồi quá thời gian cho phép. Khoản credit tạm giữ đã được hoàn lại, bạn có thể bấm Tạo lại.",
  provider_unavailable:
    "Engine dựng hình tạm thời không khả dụng. Khoản credit đã được hoàn lại vào tài khoản.",
  provider_error:
    "Quá trình kết xuất video gặp sự cố từ phía engine. Khoản credit tạm giữ đã được hoàn lại.",
  storage_error:
    "Không thể ghi hoặc đọc tệp phương tiện trên kho lưu trữ riêng tư.",
  invalid_input:
    "Dữ liệu đầu vào hoặc ảnh gốc không còn hợp lệ khi worker bắt đầu xử lý.",
};

export function describeJobErrorCode(errorCode: string | null): string {
  if (!errorCode) {
    return "Quá trình dựng video không hoàn tất. Khoản credit tạm giữ đã được hoàn trả nếu có.";
  }
  const mapped = SAFE_ERROR_CODE_DESCRIPTIONS[errorCode];
  if (mapped) {
    return mapped;
  }
  return `Job dừng với mã trạng thái "${errorCode}". Bạn có thể tạo lại bản dựng mới từ kịch bản này.`;
}
