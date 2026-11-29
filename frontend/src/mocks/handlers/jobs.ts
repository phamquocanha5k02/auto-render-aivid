import { http, HttpResponse } from "msw";
import type { components } from "@/api/types";
import { isTerminalJobStatus } from "@/lib/job-state";
import { validatePrompt } from "@/lib/validation";
import {
  authenticateRequest,
  buildMockVideoUrl,
  cancelMockJob,
  errorJson,
  MOCK_JOB_CREDIT_COST,
  mockDb,
  paginateCursor,
  scheduleMockWorkerLifecycle,
  sortNewestFirst,
  subscribeJobCommits,
} from "@/mocks/store";

type CreateJobRequest = components["schemas"]["CreateJobRequest"];
type Job = components["schemas"]["Job"];
type JobStatus = components["schemas"]["JobStatus"];
type ErrorResponse = components["schemas"]["ErrorResponse"];

const VALID_STATUSES: readonly JobStatus[] = [
  "queued",
  "processing",
  "completed",
  "failed",
  "cancelled",
];

function validateIdempotencyHeader(request: Request): string | HttpResponse<ErrorResponse> {
  const key = request.headers.get("Idempotency-Key");
  if (!key || key.length < 8 || key.length > 128) {
    return errorJson(422, "validation_error", "Thiếu hoặc sai định dạng Idempotency-Key.");
  }
  return key;
}

// Minimal valid MP4 header box bytes so <video> element does not crash on network fetch
const TINY_MP4_PLACEHOLDER = new Uint8Array([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70,
  0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00,
  0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f, 0x6d,
]);

export const jobsHandlers = [
  http.post("*/api/v1/jobs", async ({ request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;

    const idemKeyOrResp = validateIdempotencyHeader(request);
    if (idemKeyOrResp instanceof HttpResponse) return idemKeyOrResp;

    let body: CreateJobRequest;
    try {
      body = (await request.json()) as CreateJobRequest;
    } catch {
      return errorJson(422, "validation_error", "Payload tạo job không hợp lệ.");
    }

    const idemSlot = `${auth.user.id}:POST:/jobs:${idemKeyOrResp}`;
    const fingerprint = JSON.stringify(body);
    const cached = mockDb.idempotency.get(idemSlot);
    if (cached) {
      if (cached.fingerprint !== fingerprint) {
        return errorJson(409, "conflict", "Idempotency-Key đã được dùng cho yêu cầu khác.");
      }
      return HttpResponse.json(cached.responseBody as Job, { status: cached.status });
    }

    if (body.mode !== "text_to_video" && body.mode !== "image_to_video") {
      return errorJson(422, "validation_error", "Chế độ tạo video không hợp lệ.");
    }

    const promptErr = validatePrompt(body.prompt ?? "");
    if (promptErr) {
      return errorJson(422, "validation_error", promptErr);
    }

    if (body.prompt.toLowerCase().includes("[reject]")) {
      return errorJson(422, "prompt_rejected", "Mô tả chứa nội dung bị từ chối theo chính sách an toàn.");
    }

    let inputImageKey: string | null = null;
    if (body.mode === "image_to_video") {
      const upload = mockDb.uploads.get(body.input_image_key);
      if (!upload || upload.userId !== auth.user.id || !upload.uploaded) {
        return errorJson(
          422,
          "validation_error",
          "Ảnh đầu vào không tồn tại hoặc chưa hoàn tất tải lên.",
        );
      }
      inputImageKey = body.input_image_key;
    }

    if (auth.user.credits_balance < MOCK_JOB_CREDIT_COST) {
      return errorJson(402, "insufficient_credits", "Không đủ credit để tạo video mới.");
    }

    const now = new Date().toISOString();
    const jobId = crypto.randomUUID();
    auth.user.credits_balance -= MOCK_JOB_CREDIT_COST;
    mockDb.transactions.unshift({
      id: crypto.randomUUID(),
      user_id: auth.user.id,
      job_id: jobId,
      kind: "reserve",
      amount: -MOCK_JOB_CREDIT_COST,
      balance_after: auth.user.credits_balance,
      actor_user_id: null,
      reason: null,
      created_at: now,
    });

    const job: Job = {
      id: jobId,
      user_id: auth.user.id,
      source_job_id: null,
      mode: body.mode,
      prompt: body.prompt,
      input_image_key: inputImageKey,
      status: "queued",
      progress: 0,
      version: 1,
      provider: "mock",
      output_url: null,
      output_url_expires_at: null,
      error_code: null,
      created_at: now,
      updated_at: now,
      started_at: null,
      finished_at: null,
    };

    mockDb.jobs.set(jobId, job);
    mockDb.idempotency.set(idemSlot, {
      fingerprint,
      status: 201,
      responseBody: job,
    });

    scheduleMockWorkerLifecycle(jobId);
    return HttpResponse.json(job, { status: 201 });
  }),

  http.get("*/api/v1/jobs", ({ request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;

    const url = new URL(request.url);
    const statusFilter = url.searchParams.get("status");
    if (statusFilter && !(VALID_STATUSES as readonly string[]).includes(statusFilter)) {
      return errorJson(422, "validation_error", "Trạng thái lọc không hợp lệ.");
    }

    const userJobs = sortNewestFirst(mockDb.jobs.values()).filter(
      (job) => job.user_id === auth.user.id && (!statusFilter || job.status === statusFilter),
    );

    const page = paginateCursor(userJobs, url);
    if ("error" in page) return page.error;
    return HttpResponse.json(page, { status: 200 });
  }),

  http.get("*/api/v1/jobs/:jobId", ({ params, request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;

    const jobId = String(params.jobId ?? "");
    const job = mockDb.jobs.get(jobId);
    if (!job || job.user_id !== auth.user.id) {
      return errorJson(404, "not_found", "Không tìm thấy job.");
    }

    if (job.status === "completed") {
      const refreshed: Job = {
        ...job,
        output_url: buildMockVideoUrl(job.id),
        output_url_expires_at: new Date(Date.now() + 15 * 60_000).toISOString(),
      };
      mockDb.jobs.set(job.id, refreshed);
      return HttpResponse.json(refreshed, { status: 200 });
    }

    return HttpResponse.json(job, { status: 200 });
  }),

  http.post("*/api/v1/jobs/:jobId/cancel", ({ params, request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;

    const jobId = String(params.jobId ?? "");
    const job = mockDb.jobs.get(jobId);
    if (!job || job.user_id !== auth.user.id) {
      return errorJson(404, "not_found", "Không tìm thấy job.");
    }

    const cancelled = cancelMockJob(job);
    if (!cancelled.ok) return cancelled.response;
    return HttpResponse.json(cancelled.job, { status: 200 });
  }),

  http.post("*/api/v1/jobs/:jobId/retry", ({ params, request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;

    const idemKeyOrResp = validateIdempotencyHeader(request);
    if (idemKeyOrResp instanceof HttpResponse) return idemKeyOrResp;

    const sourceId = String(params.jobId ?? "");
    const sourceJob = mockDb.jobs.get(sourceId);
    if (!sourceJob || sourceJob.user_id !== auth.user.id) {
      return errorJson(404, "not_found", "Không tìm thấy job cần thử lại.");
    }

    const idemSlot = `${auth.user.id}:POST:/jobs/${sourceId}/retry:${idemKeyOrResp}`;
    const cached = mockDb.idempotency.get(idemSlot);
    if (cached) {
      return HttpResponse.json(cached.responseBody as Job, { status: cached.status });
    }

    if (sourceJob.status !== "failed" && sourceJob.status !== "cancelled") {
      return errorJson(409, "conflict", "Chỉ được thử lại các job đã thất bại hoặc đã huỷ.");
    }

    if (auth.user.credits_balance < MOCK_JOB_CREDIT_COST) {
      return errorJson(402, "insufficient_credits", "Không đủ credit để chạy lại job.");
    }

    const now = new Date().toISOString();
    const newJobId = crypto.randomUUID();
    auth.user.credits_balance -= MOCK_JOB_CREDIT_COST;
    mockDb.transactions.unshift({
      id: crypto.randomUUID(),
      user_id: auth.user.id,
      job_id: newJobId,
      kind: "reserve",
      amount: -MOCK_JOB_CREDIT_COST,
      balance_after: auth.user.credits_balance,
      actor_user_id: null,
      reason: null,
      created_at: now,
    });

    const cleanPrompt = sourceJob.prompt.replace(/\[fail\]/gi, "").trim() || sourceJob.prompt;
    const retriedJob: Job = {
      id: newJobId,
      user_id: auth.user.id,
      source_job_id: sourceJob.id,
      mode: sourceJob.mode,
      prompt: cleanPrompt,
      input_image_key: sourceJob.input_image_key,
      status: "queued",
      progress: 0,
      version: 1,
      provider: "mock",
      output_url: null,
      output_url_expires_at: null,
      error_code: null,
      created_at: now,
      updated_at: now,
      started_at: null,
      finished_at: null,
    };

    mockDb.jobs.set(newJobId, retriedJob);
    mockDb.idempotency.set(idemSlot, {
      fingerprint: sourceId,
      status: 201,
      responseBody: retriedJob,
    });

    scheduleMockWorkerLifecycle(newJobId);
    return HttpResponse.json(retriedJob, { status: 201 });
  }),

  http.get("*/api/v1/jobs/:jobId/events", ({ params, request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;

    const jobId = String(params.jobId ?? "");
    const snapshot = mockDb.jobs.get(jobId);
    if (!snapshot || snapshot.user_id !== auth.user.id) {
      return errorJson(404, "not_found", "Không tìm thấy job.");
    }

    const encoder = new TextEncoder();
    let cleanup: (() => void) | null = null;

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const sendFrame = (eventName: string, job: Job) => {
          const payload =
            `event: ${eventName}\n` +
            `id: ${job.version}\n` +
            `data: ${JSON.stringify({ job })}\n\n`;
          controller.enqueue(encoder.encode(payload));
        };

        // Subscribe BEFORE reading latest snapshot per contracts/realtime.md
        let snapshotVersion = snapshot.version;
        const unsubscribe = subscribeJobCommits(jobId, (committedJob, eventName) => {
          if (committedJob.version <= snapshotVersion) return;
          try {
            sendFrame(eventName, committedJob);
            if (isTerminalJobStatus(committedJob.status)) {
              cleanup?.();
              controller.close();
            }
          } catch {
            cleanup?.();
          }
        });

        const latestSnapshot = mockDb.jobs.get(jobId) ?? snapshot;
        snapshotVersion = latestSnapshot.version;

        controller.enqueue(encoder.encode("retry: 3000\n\n"));
        sendFrame("job.snapshot", latestSnapshot);

        if (isTerminalJobStatus(latestSnapshot.status)) {
          unsubscribe();
          controller.close();
          return;
        }

        const pingTimer = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(": ping\n\n"));
          } catch {
            cleanup?.();
          }
        }, 12_000);

        cleanup = () => {
          clearInterval(pingTimer);
          unsubscribe();
          cleanup = null;
        };

        request.signal.addEventListener("abort", () => {
          cleanup?.();
        });
      },
      cancel() {
        cleanup?.();
      },
    });

    return new HttpResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  }),

  http.get("*/mock-media/:fileName", () => {
    return new HttpResponse(TINY_MP4_PLACEHOLDER, {
      status: 200,
      headers: {
        "Content-Type": "video/mp4",
      },
    });
  }),
];
