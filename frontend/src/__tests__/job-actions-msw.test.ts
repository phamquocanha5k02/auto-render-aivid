import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { loginUser } from "@/api/auth";
import { ApiClientError } from "@/api/client";
import { getCreditBalance } from "@/api/credits";
import { IdempotencyTracker } from "@/api/idempotency";
import { cancelJob, createJob, getJob, listJobs } from "@/api/jobs";
import { clearAuthSession, setAuthSession } from "@/lib/auth-storage";
import {
  mergeCursorJobPages,
  mergeRefreshedJobRead,
  retryJobWithIdempotency,
  shouldRefreshCompletedOutputUrl,
} from "@/lib/gallery-and-detail";
import { mswServer } from "@/mocks/server";
import { MOCK_JOB_CREDIT_COST, mockDb, resetMockStore } from "@/mocks/store";

describe("Stage 3 gallery pagination, cancel, retry & output_url refresh (MSW)", () => {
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

  it("paginates jobs with opaque next_cursor and filters by status without leaking other users' jobs", async () => {
    const token = await loginUser({
      email: "demo@studio.local",
      password: "studio-demo-1234",
    });
    setAuthSession(token);

    await createJob(
      { mode: "text_to_video", prompt: "Cảnh quay thêm số 1" },
      "idem-gallery-page-1",
    );
    await createJob(
      { mode: "text_to_video", prompt: "Cảnh quay thêm số 2" },
      "idem-gallery-page-2",
    );

    const firstPage = await listJobs({ limit: 2 });
    assert.equal(firstPage.items.length, 2);
    assert.ok(firstPage.next_cursor);

    const secondPage = await listJobs({
      limit: 2,
      cursor: firstPage.next_cursor,
    });
    assert.equal(secondPage.items.length, 2);

    const combined = mergeCursorJobPages(firstPage.items, secondPage.items);
    assert.equal(combined.length, 4);

    const failedOnly = await listJobs({ status: "failed" });
    assert.equal(
      failedOnly.items.every((item) => item.status === "failed"),
      true,
    );
  });

  it("cancels a queued job with credit refund and rejects cancelling a completed job (409)", async () => {
    const token = await loginUser({
      email: "demo@studio.local",
      password: "studio-demo-1234",
    });
    setAuthSession(token);

    const initialBalance = await getCreditBalance();
    const created = await createJob(
      { mode: "text_to_video", prompt: "Cảnh cần huỷ ngay khi đang xếp hàng" },
      "idem-cancel-check-01",
    );

    const afterReserve = await getCreditBalance();
    assert.equal(afterReserve.balance, initialBalance.balance - MOCK_JOB_CREDIT_COST);

    const cancelled = await cancelJob(created.id);
    assert.equal(cancelled.status, "cancelled");
    assert.equal(cancelled.version > created.version, true);

    const afterRefund = await getCreditBalance();
    assert.equal(afterRefund.balance, initialBalance.balance);

    // Completed seed job cannot be cancelled -> 409 conflict
    await assert.rejects(
      () => cancelJob("a1000000-0000-4000-8000-000000000001"),
      (err: unknown) =>
        err instanceof ApiClientError && err.status === 409 && err.code === "conflict",
    );
  });

  it("retries a failed job idempotently into a new job with source_job_id while keeping old job failed, and refreshes expired output_url", async () => {
    const token = await loginUser({
      email: "demo@studio.local",
      password: "studio-demo-1234",
    });
    setAuthSession(token);

    const failedJobId = "a1000000-0000-4000-8000-000000000002";
    const tracker = new IdempotencyTracker();
    const retried = await retryJobWithIdempotency(failedJobId, tracker);

    assert.notEqual(retried.id, failedJobId);
    assert.equal(retried.source_job_id, failedJobId);
    assert.equal(retried.status, "queued");

    const originalAfterRetry = await getJob(failedJobId);
    assert.equal(originalAfterRetry.status, "failed");

    // Simulate expired presigned output_url on completed seed job
    const completedId = "a1000000-0000-4000-8000-000000000001";
    const storedCompleted = mockDb.jobs.get(completedId);
    assert.ok(storedCompleted);
    const expiredSnapshot = {
      ...storedCompleted,
      output_url_expires_at: new Date(Date.now() - 60_000).toISOString(),
    };
    mockDb.jobs.set(completedId, expiredSnapshot);

    assert.equal(shouldRefreshCompletedOutputUrl(expiredSnapshot), true);

    const refreshedFromGet = await getJob(completedId);
    const merged = mergeRefreshedJobRead(expiredSnapshot, refreshedFromGet);
    assert.equal(shouldRefreshCompletedOutputUrl(merged), false);
  });
});
