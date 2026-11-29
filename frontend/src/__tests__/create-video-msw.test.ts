import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { http, HttpResponse } from "msw";
import { loginUser } from "@/api/auth";
import { ApiClientError } from "@/api/client";
import { getCreditBalance } from "@/api/credits";
import { IdempotencyTracker } from "@/api/idempotency";
import { clearAuthSession, setAuthSession } from "@/lib/auth-storage";
import {
  submitCreateJobWithIdempotency,
  uploadImageWithPresign,
} from "@/lib/create-job-flow";
import { mswServer } from "@/mocks/server";
import { MOCK_JOB_CREDIT_COST, mockDb, resetMockStore } from "@/mocks/store";

describe("Stage 2 video creation & presigned image upload integration (MSW)", () => {
  before(() => {
    mswServer.listen({ onUnhandledRequest: "error" });
  });

  beforeEach(() => {
    clearAuthSession();
    resetMockStore();
  });

  after(() => {
    mswServer.close();
  });

  it("uploads a valid image via presigned PUT and creates an image_to_video job", async () => {
    const token = await loginUser({
      email: "demo@studio.local",
      password: "studio-demo-1234",
    });
    setAuthSession(token);

    const beforeBalance = await getCreditBalance();
    const imageBlob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
      type: "image/png",
    });

    const uploaded = await uploadImageWithPresign({
      blob: imageBlob,
      contentType: "image/png",
      sizeBytes: imageBlob.size,
    });
    assert.match(uploaded.objectKey, /^inputs\/.+\.png$/);

    const tracker = new IdempotencyTracker();
    const job = await submitCreateJobWithIdempotency(
      {
        mode: "image_to_video",
        prompt: "Máy quay lia chậm qua ngọn hải đăng trong sương mù",
        input_image_key: uploaded.objectKey,
      },
      tracker,
    );

    assert.equal(job.mode, "image_to_video");
    assert.equal(job.input_image_key, uploaded.objectKey);
    assert.equal(job.status, "queued");

    const afterBalance = await getCreditBalance();
    assert.equal(afterBalance.balance, beforeBalance.balance - MOCK_JOB_CREDIT_COST);
  });

  it("rejects unsupported MIME (client guard) and surfaces 402 insufficient_credits & 422 prompt_rejected", async () => {
    const token = await loginUser({
      email: "demo@studio.local",
      password: "studio-demo-1234",
    });
    setAuthSession(token);

    const gifBlob = new Blob([new Uint8Array([71, 73, 70, 56])], {
      type: "image/gif",
    });

    await assert.rejects(
      () =>
        uploadImageWithPresign({
          blob: gifBlob,
          contentType: "image/gif",
          sizeBytes: gifBlob.size,
        }),
      (err: unknown) =>
        err instanceof ApiClientError && err.code === "unsupported_media_type",
    );

    const tracker = new IdempotencyTracker();
    await assert.rejects(
      () =>
        submitCreateJobWithIdempotency(
          {
            mode: "text_to_video",
            prompt: "Cảnh thử nghiệm [reject] không hợp lệ",
          },
          tracker,
        ),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.status === 422 &&
        err.code === "prompt_rejected",
    );

    // Drain demo user's credits to 0 and verify 402 insufficient_credits
    const demoUser = Array.from(mockDb.users.values()).find(
      (u) => u.email === "demo@studio.local",
    );
    assert.ok(demoUser);
    demoUser.credits_balance = 0;

    await assert.rejects(
      () =>
        submitCreateJobWithIdempotency(
          {
            mode: "text_to_video",
            prompt: "Cảnh hoàng hôn trên vịnh Hạ Long",
          },
          tracker,
        ),
      (err: unknown) =>
        err instanceof ApiClientError &&
        err.status === 402 &&
        err.code === "insufficient_credits",
    );
  });

  it("reuses the exact Idempotency-Key when retrying after a transient network error, then rotates for the next job", async () => {
    const token = await loginUser({
      email: "demo@studio.local",
      password: "studio-demo-1234",
    });
    setAuthSession(token);

    const seenKeys: string[] = [];
    let failFirstAttempt = true;

    mswServer.use(
      http.post("*/api/v1/jobs", ({ request }) => {
        const key = request.headers.get("Idempotency-Key") ?? "";
        seenKeys.push(key);
        if (failFirstAttempt) {
          failFirstAttempt = false;
          return HttpResponse.error();
        }
        return undefined;
      }),
    );

    const tracker = new IdempotencyTracker();
    const payload = {
      mode: "text_to_video" as const,
      prompt: "Đoàn tàu đi xuyên rừng thông lúc rạng đông",
    };

    await assert.rejects(
      () => submitCreateJobWithIdempotency(payload, tracker),
      (err: unknown) =>
        err instanceof ApiClientError && err.code === "network_error",
    );

    // Wait: mswServer.use handler returning undefined does not fall through unless passthrough/resetHandlers;
    // reset custom runtime handler so the second attempt hits the real MSW jobs handler!
    mswServer.resetHandlers();

    let secondAttemptKey = "";
    mswServer.use(
      http.post("*/api/v1/jobs", async ({ request }) => {
        secondAttemptKey = request.headers.get("Idempotency-Key") ?? "";
        return HttpResponse.json(
          {
            id: "11111111-2222-4333-8444-555555555555",
            user_id: "00000000-0000-4000-8000-000000000001",
            source_job_id: null,
            mode: "text_to_video",
            prompt: payload.prompt,
            input_image_key: null,
            status: "queued",
            progress: 0,
            version: 1,
            provider: "mock",
            output_url: null,
            output_url_expires_at: null,
            error_code: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            started_at: null,
            finished_at: null,
          },
          { status: 201 },
        );
      }),
    );

    const created = await submitCreateJobWithIdempotency(payload, tracker);
    assert.equal(created.status, "queued");
    assert.equal(seenKeys.length, 1);
    assert.equal(secondAttemptKey, seenKeys[0]);

    // Subsequent submission with exact same prompt after success MUST get a brand-new key
    let thirdAttemptKey = "";
    mswServer.resetHandlers();
    mswServer.use(
      http.post("*/api/v1/jobs", ({ request }) => {
        thirdAttemptKey = request.headers.get("Idempotency-Key") ?? "";
        return HttpResponse.json(
          {
            ...created,
            id: "22222222-3333-4444-8555-666666666666",
          },
          { status: 201 },
        );
      }),
    );

    await submitCreateJobWithIdempotency(payload, tracker);
    assert.notEqual(thirdAttemptKey, secondAttemptKey);
    mswServer.resetHandlers();
  });
});
