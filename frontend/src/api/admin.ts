import type { components } from "@/api/types";
import { apiRequest } from "@/api/client";

export type AdminUser = components["schemas"]["AdminUser"];
export type UserPage = components["schemas"]["UserPage"];
export type Job = components["schemas"]["Job"];
export type JobPage = components["schemas"]["JobPage"];
export type JobStatus = components["schemas"]["JobStatus"];
export type AdjustCreditsRequest = components["schemas"]["AdjustCreditsRequest"];
export type CreditTransaction = components["schemas"]["CreditTransaction"];
export type CreditTransactionPage = components["schemas"]["CreditTransactionPage"];

export interface AdminListUsersParams {
  limit?: number;
  cursor?: string | null;
}

export function adminListUsers(params: AdminListUsersParams = {}): Promise<UserPage> {
  return apiRequest<UserPage>("/admin/users", {
    method: "GET",
    query: {
      limit: params.limit,
      cursor: params.cursor ?? undefined,
    },
  });
}

export function adminGetUser(userId: string): Promise<AdminUser> {
  return apiRequest<AdminUser>(`/admin/users/${encodeURIComponent(userId)}`, {
    method: "GET",
  });
}

export function adminAdjustCredits(
  userId: string,
  payload: AdjustCreditsRequest,
  idempotencyKey: string,
): Promise<CreditTransaction> {
  return apiRequest<CreditTransaction>(
    `/admin/users/${encodeURIComponent(userId)}/credits`,
    {
      method: "POST",
      idempotencyKey,
      body: payload,
    },
  );
}

export function adminListCreditTransactions(
  userId: string,
  params: { limit?: number; cursor?: string | null } = {},
): Promise<CreditTransactionPage> {
  return apiRequest<CreditTransactionPage>(
    `/admin/users/${encodeURIComponent(userId)}/credits/transactions`,
    {
      method: "GET",
      query: {
        limit: params.limit,
        cursor: params.cursor ?? undefined,
      },
    },
  );
}

export interface AdminListJobsParams {
  limit?: number;
  cursor?: string | null;
  userId?: string;
  status?: JobStatus;
}

export function adminListJobs(params: AdminListJobsParams = {}): Promise<JobPage> {
  return apiRequest<JobPage>("/admin/jobs", {
    method: "GET",
    query: {
      limit: params.limit,
      cursor: params.cursor ?? undefined,
      user_id: params.userId,
      status: params.status,
    },
  });
}

export function adminGetJob(jobId: string): Promise<Job> {
  return apiRequest<Job>(`/admin/jobs/${encodeURIComponent(jobId)}`, {
    method: "GET",
  });
}

export function adminCancelJob(jobId: string): Promise<Job> {
  return apiRequest<Job>(`/admin/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: "POST",
  });
}
