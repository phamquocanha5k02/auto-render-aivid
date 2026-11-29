import type { components } from "@/api/types";
import { apiRequest } from "@/api/client";

export type CreateJobRequest = components["schemas"]["CreateJobRequest"];
export type Job = components["schemas"]["Job"];
export type JobPage = components["schemas"]["JobPage"];
export type JobStatus = components["schemas"]["JobStatus"];

export function createJob(
  payload: CreateJobRequest,
  idempotencyKey: string,
): Promise<Job> {
  return apiRequest<Job>("/jobs", {
    method: "POST",
    idempotencyKey,
    body: payload,
  });
}

export interface ListJobsParams {
  limit?: number;
  cursor?: string | null;
  status?: JobStatus;
}

export function listJobs(params: ListJobsParams = {}): Promise<JobPage> {
  return apiRequest<JobPage>("/jobs", {
    method: "GET",
    query: {
      limit: params.limit,
      cursor: params.cursor ?? undefined,
      status: params.status,
    },
  });
}

export function getJob(jobId: string): Promise<Job> {
  return apiRequest<Job>(`/jobs/${encodeURIComponent(jobId)}`, {
    method: "GET",
  });
}

export function cancelJob(jobId: string): Promise<Job> {
  return apiRequest<Job>(`/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: "POST",
  });
}

export function retryJob(jobId: string, idempotencyKey: string): Promise<Job> {
  return apiRequest<Job>(`/jobs/${encodeURIComponent(jobId)}/retry`, {
    method: "POST",
    idempotencyKey,
  });
}
