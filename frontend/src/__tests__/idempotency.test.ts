import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createIdempotencyKey, IdempotencyTracker } from "@/api/idempotency";

describe("Idempotency-Key lifecycle", () => {
  it("generates keys strictly within 8..128 characters per OpenAPI contract", () => {
    const key = createIdempotencyKey();
    assert.ok(key.length >= 8, "key must be at least 8 chars");
    assert.ok(key.length <= 128, "key must be at most 128 chars");
  });

  it("reuses the exact same key when retrying the same payload after transient failure, and rotates when payload changes or succeeds", () => {
    const tracker = new IdempotencyTracker();
    const payloadA = { mode: "text_to_video" as const, prompt: "Cảnh mưa đêm Sài Gòn" };
    const payloadB = { mode: "text_to_video" as const, prompt: "Bình minh trên vịnh Hạ Long" };

    const firstKey = tracker.getOrCreateKey(payloadA);
    const retryKey = tracker.getOrCreateKey(payloadA);
    assert.equal(retryKey, firstKey);

    const changedPayloadKey = tracker.getOrCreateKey(payloadB);
    assert.notEqual(changedPayloadKey, firstKey);

    tracker.clear();
    const freshKeyAfterSuccess = tracker.getOrCreateKey(payloadB);
    assert.notEqual(freshKeyAfterSuccess, changedPayloadKey);
  });
});
