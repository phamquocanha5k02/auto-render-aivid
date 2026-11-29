import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Job } from "@/api/jobs";
import {
  describeJobErrorCode,
  mergeCursorJobPages,
  mergeRefreshedJobRead,
  shouldRefreshCompletedOutputUrl,
  upsertJobInList,
} from "@/lib/gallery-and-detail";

function makeJob(overrides: Partial<Job> & Pick<Job, "id">): Job {
  return {
    id: overrides.id,
    user_id: overrides.user_id ?? "11111111-1111-4111-8111-111111111111",
    source_job_id: overrides.source_job_id ?? null,
    mode: overrides.mode ?? "text_to_video",
    prompt: overrides.prompt ?? "Cảnh quay thử nghiệm",
    input_image_key: overrides.input_image_key ?? null,
    status: overrides.status ?? "queued",
    progress: overrides.progress ?? 0,
    version: overrides.version ?? 1,
    provider: overrides.provider ?? "mock",
    output_url: overrides.output_url ?? null,
    output_url_expires_at: overrides.output_url_expires_at ?? null,
    error_code: overrides.error_code ?? null,
    created_at: overrides.created_at ?? "2026-11-29T10:00:00Z",
    updated_at: overrides.updated_at ?? "2026-11-29T10:00:00Z",
    started_at: overrides.started_at ?? null,
    finished_at: overrides.finished_at ?? null,
  };
}

describe("gallery-and-detail pure state & contract helpers", () => {
  it("merges cursor pages without duplicates and keeps higher job.version", () => {
    const j1v2 = makeJob({ id: "j-1", version: 2, status: "processing", progress: 50 });
    const j2v1 = makeJob({ id: "j-2", version: 1, status: "queued" });

    const page1 = [j1v2, j2v1];
    // Incoming page overlaps on j-2 (newer version 3) and j-1 (stale version 1) plus new j-3
    const j1Stale = makeJob({ id: "j-1", version: 1, status: "queued", progress: 0 });
    const j2Newer = makeJob({ id: "j-2", version: 3, status: "completed", progress: 100 });
    const j3 = makeJob({ id: "j-3", version: 1, status: "failed", error_code: "provider_timeout" });

    const merged = mergeCursorJobPages(page1, [j1Stale, j2Newer, j3]);
    assert.deepEqual(
      merged.map((item) => [item.id, item.version, item.status]),
      [
        ["j-1", 2, "processing"],
        ["j-2", 3, "completed"],
        ["j-3", 1, "failed"],
      ],
    );
  });

  it("updates an item in gallery list only when incoming job.version strictly increases", () => {
    const list = [
      makeJob({ id: "j-1", version: 3, status: "processing", progress: 65 }),
      makeJob({ id: "j-2", version: 1, status: "queued", progress: 0 }),
    ];

    const ignored = upsertJobInList(
      list,
      makeJob({ id: "j-1", version: 3, status: "processing", progress: 20 }),
    );
    assert.equal(ignored[0]?.progress, 65);

    const applied = upsertJobInList(
      list,
      makeJob({ id: "j-1", version: 4, status: "completed", progress: 100 }),
    );
    assert.equal(applied[0]?.status, "completed");
    assert.equal(applied[0]?.version, 4);
  });

  it("detects expired or soon-to-expire completed output_url and adopts refreshed presigned URL at equal version", () => {
    const nowMs = Date.parse("2026-11-29T12:00:00Z");

    const expiredJob = makeJob({
      id: "j-completed",
      status: "completed",
      progress: 100,
      version: 4,
      output_url: "https://storage.local/old-sig",
      output_url_expires_at: "2026-11-29T11:59:50Z",
    });
    assert.equal(shouldRefreshCompletedOutputUrl(expiredJob, nowMs), true);

    const freshReadSameVersion = makeJob({
      ...expiredJob,
      output_url: "https://storage.local/new-sig",
      output_url_expires_at: "2026-11-29T12:15:00Z",
    });

    const adopted = mergeRefreshedJobRead(expiredJob, freshReadSameVersion);
    assert.equal(adopted.output_url, "https://storage.local/new-sig");
    assert.equal(adopted.output_url_expires_at, "2026-11-29T12:15:00Z");
    assert.equal(shouldRefreshCompletedOutputUrl(adopted, nowMs), false);

    // Still rejects older version from an out-of-order read
    const staleVersionRead = makeJob({
      ...freshReadSameVersion,
      version: 3,
      status: "processing",
      progress: 80,
    });
    const guarded = mergeRefreshedJobRead(adopted, staleVersionRead);
    assert.equal(guarded.version, 4);
    assert.equal(guarded.status, "completed");
  });

  it("formats safe error_code descriptions without leaking raw undefined", () => {
    const timeoutMsg = describeJobErrorCode("provider_timeout");
    assert.equal(timeoutMsg.length > 10, true);

    const fallbackMsg = describeJobErrorCode(null);
    assert.equal(fallbackMsg.length > 10, true);
  });
});
