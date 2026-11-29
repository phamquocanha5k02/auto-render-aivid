import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { components } from "@/api/types";
import {
  applyIncomingJob,
  canCancelJob,
  canRetryJob,
  isTerminalJobStatus,
} from "@/lib/job-state";
import {
  validateAdjustCredits,
  validateImageFileMeta,
  validatePrompt,
  validateRegisterInput,
} from "@/lib/validation";

type Job = components["schemas"]["Job"];

function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: "8b962601-44dc-47fd-80c3-526bda9ea74a",
    user_id: "11111111-1111-4111-8111-111111111111",
    source_job_id: null,
    mode: "text_to_video",
    prompt: "Một đoàn tàu xuyên mây lúc hoàng hôn",
    input_image_key: null,
    status: "queued",
    progress: 0,
    version: 1,
    provider: "mock",
    output_url: null,
    output_url_expires_at: null,
    error_code: null,
    created_at: "2026-11-29T10:00:00Z",
    updated_at: "2026-11-29T10:00:00Z",
    started_at: null,
    finished_at: null,
    ...overrides,
  };
}

describe("job-state version ordering & transitions", () => {
  it("applies incoming job only when version strictly increases for the same job id", () => {
    const v2 = makeJob({ status: "processing", progress: 45, version: 2 });
    const staleV1 = makeJob({ status: "queued", progress: 0, version: 1 });
    const duplicateV2 = makeJob({ status: "processing", progress: 45, version: 2 });
    const newerV3 = makeJob({
      status: "completed",
      progress: 100,
      version: 3,
      output_url: "https://storage.local/video.mp4",
    });

    assert.deepEqual(applyIncomingJob(null, v2), v2);
    assert.equal(applyIncomingJob(v2, staleV1), v2);
    assert.equal(applyIncomingJob(v2, duplicateV2), v2);
    assert.deepEqual(applyIncomingJob(v2, newerV3), newerV3);
  });

  it("enforces terminal, cancelable, and retryable rules from contract", () => {
    assert.equal(isTerminalJobStatus("queued"), false);
    assert.equal(isTerminalJobStatus("processing"), false);
    assert.equal(isTerminalJobStatus("completed"), true);
    assert.equal(isTerminalJobStatus("failed"), true);
    assert.equal(isTerminalJobStatus("cancelled"), true);

    assert.equal(canCancelJob("queued"), true);
    assert.equal(canCancelJob("processing"), true);
    assert.equal(canCancelJob("completed"), false);

    assert.equal(canRetryJob("failed"), true);
    assert.equal(canRetryJob("cancelled"), true);
    assert.equal(canRetryJob("completed"), false);
    assert.equal(canRetryJob("processing"), false);
  });
});

describe("contract boundary validation", () => {
  it("validates register email <= 320 chars and password 12..128 chars", () => {
    assert.notEqual(validateRegisterInput("user@example.com", "short123"), null);
    assert.equal(validateRegisterInput("user@example.com", "mat-khau-hop-le-123456"), null);
  });

  it("validates prompt 1..2000 chars and image file MIME/size <= 10 MiB", () => {
    assert.notEqual(validatePrompt("   "), null);
    assert.notEqual(validatePrompt("a".repeat(2001)), null);
    assert.equal(validatePrompt("Chuyển động máy quay dolly chậm"), null);

    assert.notEqual(validateImageFileMeta("image/gif", 1024), null);
    assert.notEqual(validateImageFileMeta("image/png", 10_485_761), null);
    assert.equal(validateImageFileMeta("image/webp", 10_485_760), null);
  });

  it("validates admin credit adjustment amount !== 0 and reason 3..500 chars", () => {
    assert.notEqual(validateAdjustCredits(0, "Cấp bù credit"), null);
    assert.notEqual(validateAdjustCredits(50, "ok"), null);
    assert.equal(validateAdjustCredits(50, "Cấp credit thử nghiệm ban đầu"), null);
  });
});
