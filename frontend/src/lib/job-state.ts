import type { components } from "@/api/types";

export type Job = components["schemas"]["Job"];
export type JobStatus = components["schemas"]["JobStatus"];
export type JobMode = components["schemas"]["JobMode"];

const TERMINAL_STATUSES: ReadonlySet<JobStatus> = new Set([
  "completed",
  "failed",
  "cancelled",
]);

export function isTerminalJobStatus(status: JobStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

export function canCancelJob(status: JobStatus): boolean {
  return status === "queued" || status === "processing";
}

export function canRetryJob(status: JobStatus): boolean {
  return status === "failed" || status === "cancelled";
}

export function applyIncomingJob<T extends { id: string; version: number }>(
  current: T | null,
  incoming: T,
): T {
  if (current && current.id === incoming.id && incoming.version <= current.version) {
    return current;
  }
  return incoming;
}

export const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  queued: "Đang xếp hàng",
  processing: "Đang dựng hình",
  completed: "Hoàn tất",
  failed: "Thất bại",
  cancelled: "Đã huỷ",
};

export const JOB_MODE_LABELS: Record<JobMode, string> = {
  text_to_video: "Văn bản sang Video",
  image_to_video: "Hình ảnh sang Video",
};
