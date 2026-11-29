import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { http, HttpResponse } from "msw";
import {
  adminCancelJob,
  adminGetUser,
  adminListCreditTransactions,
  adminListJobs,
  adminListUsers,
} from "@/api/admin";
import { loginUser } from "@/api/auth";
import { ApiClientError } from "@/api/client";
import { listCreditTransactions } from "@/api/credits";
import { IdempotencyTracker } from "@/api/idempotency";
import { createJob } from "@/api/jobs";
import { clearAuthSession, setAuthSession } from "@/lib/auth-storage";
import {
  mergeUniqueById,
  submitAdminCreditAdjustment,
} from "@/lib/credits-and-admin";
import { mswServer } from "@/mocks/server";
import { MOCK_JOB_CREDIT_COST, resetMockStore } from "@/mocks/store";

describe("Stage 4 credit ledger & admin management integration (MSW)", () => {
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

  it("paginates user credit transactions via opaque cursor", async () => {
    const token = await loginUser({
      email: "demo@studio.local",
      password: "studio-demo-1234",
    });
    setAuthSession(token);

    const page1 = await listCreditTransactions({ limit: 2 });
    assert.equal(page1.items.length, 2);
    assert.ok(page1.next_cursor);

    const page2 = await listCreditTransactions({
      limit: 2,
      cursor: page1.next_cursor,
    });
    assert.equal(page2.items.length, 2);

    const merged = mergeUniqueById(page1.items, page2.items);
    assert.equal(merged.length, 4);
  });

  it("adjusts user credits as admin with Idempotency-Key retry protection, audits reason, and blocks negative balance (409)", async () => {
    const adminToken = await loginUser({
      email: "admin@studio.local",
      password: "studio-admin-1234",
    });
    setAuthSession(adminToken);

    const usersPage = await adminListUsers({ limit: 10 });
    const demoUser = usersPage.items.find((u) => u.email === "demo@studio.local");
    assert.ok(demoUser);

    let failOnce = true;
    const capturedKeys: string[] = [];
    mswServer.use(
      http.post("*/api/v1/admin/users/:userId/credits", ({ request }) => {
        capturedKeys.push(request.headers.get("Idempotency-Key") ?? "");
        if (failOnce) {
          failOnce = false;
          return HttpResponse.error();
        }
        return undefined;
      }),
    );

    const tracker = new IdempotencyTracker();
    const payload = {
      amount: 25,
      reason: "Bù credit kiểm thử tích hợp",
    };

    await assert.rejects(
      () => submitAdminCreditAdjustment(demoUser.id, payload, tracker),
      (err: unknown) => err instanceof ApiClientError && err.code === "network_error",
    );

    // Restore default MSW handler and capture retried header via listener
    mswServer.resetHandlers();

    const tx = await submitAdminCreditAdjustment(demoUser.id, payload, tracker);
    assert.equal(tx.kind, "adjustment");
    assert.equal(tx.amount, 25);
    assert.equal(tx.balance_after, demoUser.credits_balance + 25);
    assert.equal(tx.reason, "Bù credit kiểm thử tích hợp");
    assert.equal(capturedKeys.length, 1);

    const updatedUser = await adminGetUser(demoUser.id);
    assert.equal(updatedUser.credits_balance, demoUser.credits_balance + 25);

    const userLedger = await adminListCreditTransactions(demoUser.id, { limit: 5 });
    assert.equal(userLedger.items[0]?.id, tx.id);

    // Deducting more than available balance returns 409 conflict
    await assert.rejects(
      () =>
        submitAdminCreditAdjustment(
          demoUser.id,
          { amount: -999_999, reason: "Trừ quá số dư hiện có" },
          tracker,
        ),
      (err: unknown) =>
        err instanceof ApiClientError && err.status === 409 && err.code === "conflict",
    );
  });

  it("allows admin to filter jobs by user_id/status and cancel any user's active job with refund", async () => {
    // Demo user creates a queued job first
    const demoToken = await loginUser({
      email: "demo@studio.local",
      password: "studio-demo-1234",
    });
    setAuthSession(demoToken);

    const createdJob = await createJob(
      { mode: "text_to_video", prompt: "Job của user thường cần admin can thiệp" },
      "idem-admin-cancel-target",
    );

    // Switch session to admin
    const adminToken = await loginUser({
      email: "admin@studio.local",
      password: "studio-admin-1234",
    });
    setAuthSession(adminToken);

    const beforeCancelUser = await adminGetUser(createdJob.user_id);

    const filteredJobs = await adminListJobs({
      userId: createdJob.user_id,
      status: "queued",
    });
    assert.equal(
      filteredJobs.items.some((j) => j.id === createdJob.id),
      true,
    );

    const cancelled = await adminCancelJob(createdJob.id);
    assert.equal(cancelled.status, "cancelled");

    const afterCancelUser = await adminGetUser(createdJob.user_id);
    assert.equal(
      afterCancelUser.credits_balance,
      beforeCancelUser.credits_balance + MOCK_JOB_CREDIT_COST,
    );
  });
});
