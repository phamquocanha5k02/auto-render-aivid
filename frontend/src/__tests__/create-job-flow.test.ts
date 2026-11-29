import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiClientError } from "@/api/client";
import {
  buildCreateJobPayload,
  describeCreateJobError,
  truncateMiddleFilename,
} from "@/lib/create-job-flow";

describe("create-job-flow pure helpers", () => {
  it("builds strict TextJobRequest without extra properties", () => {
    const result = buildCreateJobPayload({
      mode: "text_to_video",
      prompt: "  Cận cảnh giọt mưa rơi trên mặt hồ phẳng lặng lúc bình minh  ",
      inputImageKey: "inputs/ignored-in-text-mode.png",
    });

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.deepEqual(result.payload, {
        mode: "text_to_video",
        prompt: "Cận cảnh giọt mưa rơi trên mặt hồ phẳng lặng lúc bình minh",
      });
      assert.equal("input_image_key" in result.payload, false);
    }
  });

  it("requires uploaded inputImageKey when mode is image_to_video", () => {
    const missing = buildCreateJobPayload({
      mode: "image_to_video",
      prompt: "Chuyển động máy quay dolly nhẹ vào chủ thể",
      inputImageKey: null,
    });
    assert.equal(missing.ok, false);

    const ready = buildCreateJobPayload({
      mode: "image_to_video",
      prompt: "Chuyển động máy quay dolly nhẹ vào chủ thể",
      inputImageKey: "inputs/u1/frame-01.webp",
    });
    assert.equal(ready.ok, true);
    if (ready.ok) {
      assert.deepEqual(ready.payload, {
        mode: "image_to_video",
        prompt: "Chuyển động máy quay dolly nhẹ vào chủ thể",
        input_image_key: "inputs/u1/frame-01.webp",
      });
    }
  });

  it("rejects whitespace-only prompts and prompts exceeding 2000 characters", () => {
    const blank = buildCreateJobPayload({
      mode: "text_to_video",
      prompt: "    \n\t  ",
      inputImageKey: null,
    });
    assert.equal(blank.ok, false);

    const exactLimit = buildCreateJobPayload({
      mode: "text_to_video",
      prompt: "a".repeat(2000),
      inputImageKey: null,
    });
    assert.equal(exactLimit.ok, true);

    const overLimit = buildCreateJobPayload({
      mode: "text_to_video",
      prompt: "v".repeat(2001),
      inputImageKey: null,
    });
    assert.equal(overLimit.ok, false);
  });

  it("maps API contract error codes and preserves Idempotency-Key only on transient failures", () => {
    const networkErr = describeCreateJobError(
      new ApiClientError({
        status: 0,
        code: "network_error",
        message: "Mất kết nối mạng.",
      }),
    );
    assert.equal(networkErr.kind, "network");
    assert.equal(networkErr.preserveIdempotencyKey, true);

    const rateLimited = describeCreateJobError(
      new ApiClientError({
        status: 429,
        code: "rate_limited",
        message: "Quá giới hạn yêu cầu.",
        retryAfterSeconds: 18,
      }),
    );
    assert.equal(rateLimited.kind, "rate_limit");
    assert.equal(rateLimited.retryAfterSeconds, 18);
    assert.equal(rateLimited.preserveIdempotencyKey, true);
    assert.match(rateLimited.detail, /18/);

    const insufficientCredits = describeCreateJobError(
      new ApiClientError({
        status: 402,
        code: "insufficient_credits",
        message: "Không đủ credit.",
      }),
    );
    assert.equal(insufficientCredits.kind, "credits");
    assert.equal(insufficientCredits.preserveIdempotencyKey, false);

    const promptRejected = describeCreateJobError(
      new ApiClientError({
        status: 422,
        code: "prompt_rejected",
        message: "Mô tả vi phạm chính sách.",
      }),
    );
    assert.equal(promptRejected.kind, "policy");
    assert.equal(promptRejected.preserveIdempotencyKey, false);
  });

  it("middle-truncates long unbreakable filenames while keeping the extension visible", () => {
    assert.equal(truncateMiddleFilename("frame.png", 28), "frame.png");
    const longName =
      "storyboard_scene_04_ultra_wide_establishing_shot_v12_final_render.webp";
    const shortened = truncateMiddleFilename(longName, 32);
    assert.equal(shortened.length <= 32, true);
    assert.equal(shortened.endsWith(".webp"), true);
    assert.equal(shortened.includes("…"), true);
  });
});
