import { HttpResponse } from "msw";
import type { components } from "@/api/types";

type User = components["schemas"]["User"];
type AdminUser = components["schemas"]["AdminUser"];
type Job = components["schemas"]["Job"];
type JobStatus = components["schemas"]["JobStatus"];
type CreditTransaction = components["schemas"]["CreditTransaction"];
type ErrorResponse = components["schemas"]["ErrorResponse"];

export interface MockUserRecord extends AdminUser {
  password: string;
}

export interface IdempotencyEntry {
  fingerprint: string;
  status: number;
  responseBody: unknown;
}

export interface PresignedUploadRecord {
  userId: string;
  contentType: string;
  sizeBytes: number;
  uploaded: boolean;
}

export type JobCommitListener = (job: Job, eventName: string) => void;

export const MOCK_JOB_CREDIT_COST = 10;

interface MockDatabase {
  users: Map<string, MockUserRecord>;
  tokens: Map<string, { userId: string; expiresAtMs: number }>;
  jobs: Map<string, Job>;
  transactions: CreditTransaction[];
  uploads: Map<string, PresignedUploadRecord>;
  idempotency: Map<string, IdempotencyEntry>;
  jobListeners: Map<string, Set<JobCommitListener>>;
  timers: Set<ReturnType<typeof setTimeout>>;
  stepDelayMs: number;
}

const DEMO_USER_ID = "11111111-1111-4111-8111-111111111111";
const ADMIN_USER_ID = "99999999-9999-4999-8999-999999999999";

function createInitialDb(stepDelayMs = 450): MockDatabase {
  const users = new Map<string, MockUserRecord>();
  users.set(DEMO_USER_ID, {
    id: DEMO_USER_ID,
    email: "demo@studio.local",
    password: "studio-demo-1234",
    role: "user",
    credits_balance: 120,
    created_at: "2026-11-28T08:00:00Z",
  });
  users.set(ADMIN_USER_ID, {
    id: ADMIN_USER_ID,
    email: "admin@studio.local",
    password: "studio-admin-1234",
    role: "admin",
    credits_balance: 500,
    created_at: "2026-11-27T08:00:00Z",
  });

  const jobs = new Map<string, Job>();
  const seedCompletedId = "a1000000-0000-4000-8000-000000000001";
  const seedFailedId = "a1000000-0000-4000-8000-000000000002";

  jobs.set(seedCompletedId, {
    id: seedCompletedId,
    user_id: DEMO_USER_ID,
    source_job_id: null,
    mode: "text_to_video",
    prompt: "Cú máy flycam xuyên qua thung lũng sương mù lúc bình minh, ánh nắng vàng ấm chiếu qua tán thông",
    input_image_key: null,
    status: "completed",
    progress: 100,
    version: 4,
    provider: "mock",
    output_url: buildMockVideoUrl(seedCompletedId),
    output_url_expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
    error_code: null,
    created_at: "2026-11-29T09:15:00Z",
    updated_at: "2026-11-29T09:15:25Z",
    started_at: "2026-11-29T09:15:02Z",
    finished_at: "2026-11-29T09:15:25Z",
  });

  jobs.set(seedFailedId, {
    id: seedFailedId,
    user_id: DEMO_USER_ID,
    source_job_id: null,
    mode: "text_to_video",
    prompt: "Chuyển động dolly cận cảnh giọt mưa rơi trên mặt kính phản chiếu đèn phố đêm",
    input_image_key: null,
    status: "failed",
    progress: 40,
    version: 3,
    provider: "mock",
    output_url: null,
    output_url_expires_at: null,
    error_code: "provider_timeout",
    created_at: "2026-11-29T08:30:00Z",
    updated_at: "2026-11-29T08:30:18Z",
    started_at: "2026-11-29T08:30:02Z",
    finished_at: "2026-11-29T08:30:18Z",
  });

  const transactions: CreditTransaction[] = [
    {
      id: "c1000000-0000-4000-8000-000000000004",
      user_id: DEMO_USER_ID,
      job_id: seedCompletedId,
      kind: "reserve",
      amount: -MOCK_JOB_CREDIT_COST,
      balance_after: 120,
      actor_user_id: null,
      reason: null,
      created_at: "2026-11-29T09:15:00Z",
    },
    {
      id: "c1000000-0000-4000-8000-000000000003",
      user_id: DEMO_USER_ID,
      job_id: seedFailedId,
      kind: "refund",
      amount: MOCK_JOB_CREDIT_COST,
      balance_after: 130,
      actor_user_id: null,
      reason: null,
      created_at: "2026-11-29T08:30:18Z",
    },
    {
      id: "c1000000-0000-4000-8000-000000000002",
      user_id: DEMO_USER_ID,
      job_id: seedFailedId,
      kind: "reserve",
      amount: -MOCK_JOB_CREDIT_COST,
      balance_after: 120,
      actor_user_id: null,
      reason: null,
      created_at: "2026-11-29T08:30:00Z",
    },
    {
      id: "c1000000-0000-4000-8000-000000000001",
      user_id: DEMO_USER_ID,
      job_id: null,
      kind: "adjustment",
      amount: 130,
      balance_after: 130,
      actor_user_id: ADMIN_USER_ID,
      reason: "Khởi tạo số dư studio dùng thử",
      created_at: "2026-11-28T08:00:00Z",
    },
  ];

  return {
    users,
    tokens: new Map(),
    jobs,
    transactions,
    uploads: new Map(),
    idempotency: new Map(),
    jobListeners: new Map(),
    timers: new Set(),
    stepDelayMs,
  };
}

export let mockDb: MockDatabase = createInitialDb(
  typeof window === "undefined" ? 30 : 900,
);

export function resetMockStore(): void {
  for (const timer of mockDb.timers) {
    clearTimeout(timer);
  }
  mockDb = createInitialDb(typeof window === "undefined" ? 30 : 900);
}

export function buildMockVideoUrl(jobId: string): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:8000";
  return `${origin}/mock-media/${encodeURIComponent(jobId)}.mp4?sig=${Date.now()}`;
}

export function toPublicUser(record: MockUserRecord): User {
  return {
    id: record.id,
    email: record.email,
    role: record.role,
    created_at: record.created_at,
  };
}

export function toAdminUser(record: MockUserRecord): AdminUser {
  return {
    id: record.id,
    email: record.email,
    role: record.role,
    credits_balance: record.credits_balance,
    created_at: record.created_at,
  };
}

export function errorJson(
  status: number,
  code: string,
  message: string,
  extraHeaders?: Record<string, string>,
): HttpResponse<ErrorResponse> {
  return HttpResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    {
      status,
      headers: extraHeaders,
    },
  );
}

export function authenticateRequest(
  request: Request,
): { user: MockUserRecord } | { response: HttpResponse<ErrorResponse> } {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return { response: errorJson(401, "unauthorized", "Cần đăng nhập.") };
  }
  const token = authHeader.slice("Bearer ".length).trim();
  const session = mockDb.tokens.get(token);
  if (!session || session.expiresAtMs <= Date.now()) {
    if (session) mockDb.tokens.delete(token);
    return { response: errorJson(401, "unauthorized", "Phiên đăng nhập đã hết hạn.") };
  }
  const user = mockDb.users.get(session.userId);
  if (!user) {
    return { response: errorJson(401, "unauthorized", "Tài khoản không hợp lệ.") };
  }
  return { user };
}

export function requireAdminRequest(
  request: Request,
): { admin: MockUserRecord } | { response: HttpResponse<ErrorResponse> } {
  const authResult = authenticateRequest(request);
  if ("response" in authResult) return authResult;
  if (authResult.user.role !== "admin") {
    return { response: errorJson(403, "forbidden", "Không có quyền thực hiện.") };
  }
  return { admin: authResult.user };
}

export function paginateCursor<T extends { id: string; created_at: string }>(
  allSorted: T[],
  url: URL,
): { items: T[]; next_cursor: string | null } | { error: HttpResponse<ErrorResponse> } {
  const rawLimit = url.searchParams.get("limit");
  let limit = 20;
  if (rawLimit !== null) {
    const parsed = Number.parseInt(rawLimit, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100) {
      return { error: errorJson(422, "validation_error", "Tham số limit phải từ 1 đến 100.") };
    }
    limit = parsed;
  }

  const cursor = url.searchParams.get("cursor");
  let startIndex = 0;
  if (cursor) {
    const idx = allSorted.findIndex((item) => item.id === cursor);
    if (idx === -1) {
      return { error: errorJson(422, "validation_error", "Cursor phân trang không hợp lệ.") };
    }
    startIndex = idx + 1;
  }

  const slice = allSorted.slice(startIndex, startIndex + limit);
  const hasMore = startIndex + limit < allSorted.length;
  const lastItem = slice[slice.length - 1];
  return {
    items: slice,
    next_cursor: hasMore && lastItem ? lastItem.id : null,
  };
}

export function sortNewestFirst<T extends { id: string; created_at: string }>(items: Iterable<T>): T[] {
  return Array.from(items).sort((a, b) => {
    const timeDiff = Date.parse(b.created_at) - Date.parse(a.created_at);
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });
}

export function subscribeJobCommits(jobId: string, listener: JobCommitListener): () => void {
  let set = mockDb.jobListeners.get(jobId);
  if (!set) {
    set = new Set();
    mockDb.jobListeners.set(jobId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
  };
}

function emitJobCommit(job: Job, eventName: string): void {
  const listeners = mockDb.jobListeners.get(job.id);
  if (!listeners) return;
  for (const listener of listeners) {
    listener(job, eventName);
  }
}

export function refundJobCreditsOnce(job: Job): void {
  const alreadyRefunded = mockDb.transactions.some(
    (tx) => tx.job_id === job.id && tx.kind === "refund",
  );
  if (alreadyRefunded) return;

  const owner = mockDb.users.get(job.user_id);
  if (!owner) return;

  owner.credits_balance += MOCK_JOB_CREDIT_COST;
  mockDb.transactions.unshift({
    id: crypto.randomUUID(),
    user_id: owner.id,
    job_id: job.id,
    kind: "refund",
    amount: MOCK_JOB_CREDIT_COST,
    balance_after: owner.credits_balance,
    actor_user_id: null,
    reason: null,
    created_at: new Date().toISOString(),
  });
}

export function cancelMockJob(job: Job): { ok: true; job: Job } | { ok: false; response: HttpResponse<ErrorResponse> } {
  if (job.status === "cancelled") {
    return { ok: true, job };
  }
  if (job.status === "completed" || job.status === "failed") {
    return {
      ok: false,
      response: errorJson(409, "conflict", "Không thể huỷ job đã kết thúc."),
    };
  }

  const now = new Date().toISOString();
  const updated: Job = {
    ...job,
    status: "cancelled",
    version: job.version + 1,
    updated_at: now,
    finished_at: now,
  };
  mockDb.jobs.set(updated.id, updated);
  refundJobCreditsOnce(updated);
  emitJobCommit(updated, "job.cancelled");
  return { ok: true, job: updated };
}

export function scheduleMockWorkerLifecycle(jobId: string): void {
  const step = (delayMultiplier: number, fn: () => void) => {
    const timer = setTimeout(() => {
      mockDb.timers.delete(timer);
      fn();
    }, mockDb.stepDelayMs * delayMultiplier);
    mockDb.timers.add(timer);
  };

  step(1, () => {
    const current = mockDb.jobs.get(jobId);
    if (!current || current.status !== "queued") return;
    const now = new Date().toISOString();
    const updated: Job = {
      ...current,
      status: "processing",
      progress: 30,
      version: current.version + 1,
      started_at: now,
      updated_at: now,
    };
    mockDb.jobs.set(jobId, updated);
    emitJobCommit(updated, "job.progress");
  });

  step(2, () => {
    const current = mockDb.jobs.get(jobId);
    if (!current || current.status !== "processing") return;
    const now = new Date().toISOString();
    const updated: Job = {
      ...current,
      progress: 72,
      version: current.version + 1,
      updated_at: now,
    };
    mockDb.jobs.set(jobId, updated);
    emitJobCommit(updated, "job.progress");
  });

  step(3, () => {
    const current = mockDb.jobs.get(jobId);
    if (!current || current.status !== "processing") return;
    const now = new Date().toISOString();
    const shouldFail = current.prompt.toLowerCase().includes("[fail]");

    if (shouldFail) {
      const failedJob: Job = {
        ...current,
        status: "failed" as JobStatus,
        version: current.version + 1,
        error_code: "provider_render_failed",
        updated_at: now,
        finished_at: now,
      };
      mockDb.jobs.set(jobId, failedJob);
      refundJobCreditsOnce(failedJob);
      emitJobCommit(failedJob, "job.failed");
      return;
    }

    const completedJob: Job = {
      ...current,
      status: "completed" as JobStatus,
      progress: 100,
      version: current.version + 1,
      output_url: buildMockVideoUrl(jobId),
      output_url_expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
      updated_at: now,
      finished_at: now,
    };
    mockDb.jobs.set(jobId, completedJob);
    emitJobCommit(completedJob, "job.completed");
  });
}
