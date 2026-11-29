import { http, HttpResponse } from "msw";
import type { components } from "@/api/types";
import { validateAdjustCredits } from "@/lib/validation";
import {
  cancelMockJob,
  errorJson,
  mockDb,
  paginateCursor,
  requireAdminRequest,
  sortNewestFirst,
  toAdminUser,
} from "@/mocks/store";

type AdjustCreditsRequest = components["schemas"]["AdjustCreditsRequest"];
type CreditTransaction = components["schemas"]["CreditTransaction"];

export const adminHandlers = [
  http.get("*/api/v1/admin/users", ({ request }) => {
    const adminCheck = requireAdminRequest(request);
    if ("response" in adminCheck) return adminCheck.response;

    const url = new URL(request.url);
    const users = sortNewestFirst(
      Array.from(mockDb.users.values()).map(toAdminUser),
    );
    const page = paginateCursor(users, url);
    if ("error" in page) return page.error;
    return HttpResponse.json(page, { status: 200 });
  }),

  http.get("*/api/v1/admin/users/:userId", ({ params, request }) => {
    const adminCheck = requireAdminRequest(request);
    if ("response" in adminCheck) return adminCheck.response;

    const userId = String(params.userId ?? "");
    const target = mockDb.users.get(userId);
    if (!target) {
      return errorJson(404, "not_found", "Không tìm thấy người dùng.");
    }
    return HttpResponse.json(toAdminUser(target), { status: 200 });
  }),

  http.post("*/api/v1/admin/users/:userId/credits", async ({ params, request }) => {
    const adminCheck = requireAdminRequest(request);
    if ("response" in adminCheck) return adminCheck.response;

    const idemKey = request.headers.get("Idempotency-Key");
    if (!idemKey || idemKey.length < 8 || idemKey.length > 128) {
      return errorJson(422, "validation_error", "Thiếu hoặc sai định dạng Idempotency-Key.");
    }

    const userId = String(params.userId ?? "");
    const target = mockDb.users.get(userId);
    if (!target) {
      return errorJson(404, "not_found", "Không tìm thấy người dùng.");
    }

    let body: AdjustCreditsRequest;
    try {
      body = (await request.json()) as AdjustCreditsRequest;
    } catch {
      return errorJson(422, "validation_error", "Dữ liệu điều chỉnh credit không hợp lệ.");
    }

    const idemSlot = `${adminCheck.admin.id}:POST:/admin/users/${userId}/credits:${idemKey}`;
    const fingerprint = JSON.stringify(body);
    const cached = mockDb.idempotency.get(idemSlot);
    if (cached) {
      if (cached.fingerprint !== fingerprint) {
        return errorJson(409, "conflict", "Idempotency-Key đã được dùng với nội dung khác.");
      }
      return HttpResponse.json(cached.responseBody as CreditTransaction, { status: cached.status });
    }

    const validationErr = validateAdjustCredits(body.amount, body.reason ?? "");
    if (validationErr) {
      return errorJson(422, "validation_error", validationErr);
    }

    const nextBalance = target.credits_balance + body.amount;
    if (nextBalance < 0) {
      return errorJson(409, "conflict", "Số dư sau điều chỉnh không được âm.");
    }

    target.credits_balance = nextBalance;
    const tx: CreditTransaction = {
      id: crypto.randomUUID(),
      user_id: target.id,
      job_id: null,
      kind: "adjustment",
      amount: body.amount,
      balance_after: nextBalance,
      actor_user_id: adminCheck.admin.id,
      reason: body.reason.trim(),
      created_at: new Date().toISOString(),
    };
    mockDb.transactions.unshift(tx);
    mockDb.idempotency.set(idemSlot, {
      fingerprint,
      status: 201,
      responseBody: tx,
    });

    return HttpResponse.json(tx, { status: 201 });
  }),

  http.get("*/api/v1/admin/users/:userId/credits/transactions", ({ params, request }) => {
    const adminCheck = requireAdminRequest(request);
    if ("response" in adminCheck) return adminCheck.response;

    const userId = String(params.userId ?? "");
    if (!mockDb.users.has(userId)) {
      return errorJson(404, "not_found", "Không tìm thấy người dùng.");
    }

    const url = new URL(request.url);
    const txs = sortNewestFirst(
      mockDb.transactions.filter((tx) => tx.user_id === userId),
    );
    const page = paginateCursor(txs, url);
    if ("error" in page) return page.error;
    return HttpResponse.json(page, { status: 200 });
  }),

  http.get("*/api/v1/admin/jobs", ({ request }) => {
    const adminCheck = requireAdminRequest(request);
    if ("response" in adminCheck) return adminCheck.response;

    const url = new URL(request.url);
    const userIdFilter = url.searchParams.get("user_id");
    const statusFilter = url.searchParams.get("status");

    const jobs = sortNewestFirst(mockDb.jobs.values()).filter((job) => {
      if (userIdFilter && job.user_id !== userIdFilter) return false;
      if (statusFilter && job.status !== statusFilter) return false;
      return true;
    });

    const page = paginateCursor(jobs, url);
    if ("error" in page) return page.error;
    return HttpResponse.json(page, { status: 200 });
  }),

  http.get("*/api/v1/admin/jobs/:jobId", ({ params, request }) => {
    const adminCheck = requireAdminRequest(request);
    if ("response" in adminCheck) return adminCheck.response;

    const jobId = String(params.jobId ?? "");
    const job = mockDb.jobs.get(jobId);
    if (!job) {
      return errorJson(404, "not_found", "Không tìm thấy job.");
    }
    return HttpResponse.json(job, { status: 200 });
  }),

  http.post("*/api/v1/admin/jobs/:jobId/cancel", ({ params, request }) => {
    const adminCheck = requireAdminRequest(request);
    if ("response" in adminCheck) return adminCheck.response;

    const jobId = String(params.jobId ?? "");
    const job = mockDb.jobs.get(jobId);
    if (!job) {
      return errorJson(404, "not_found", "Không tìm thấy job.");
    }

    const cancelled = cancelMockJob(job);
    if (!cancelled.ok) return cancelled.response;
    return HttpResponse.json(cancelled.job, { status: 200 });
  }),
];
