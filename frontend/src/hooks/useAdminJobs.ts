"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  adminCancelJob,
  adminGetJob,
  adminListJobs,
  type Job,
  type JobStatus,
} from "@/api/admin";
import { ApiClientError } from "@/api/client";
import { useAuth } from "@/hooks/useAuth";
import { triggerCreditBalanceRefresh } from "@/hooks/useCreditBalance";
import { describeCreateJobError } from "@/lib/create-job-flow";
import { isValidUuidFilter } from "@/lib/credits-and-admin";
import {
  mergeCursorJobPages,
  mergeRefreshedJobRead,
  upsertJobInList,
} from "@/lib/gallery-and-detail";

export type AdminJobStatusFilter = "all" | JobStatus;

const JOBS_PAGE_LIMIT = 15;

export interface UseAdminJobsResult {
  statusFilter: AdminJobStatusFilter;
  userIdInput: string;
  appliedUserId: string;
  userIdValidationError: string | null;
  jobs: Job[];
  nextCursor: string | null;
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
  selectedJob: Job | null;
  isLoadingSelectedJob: boolean;
  cancellingJobId: string | null;
  setStatusFilter: (next: AdminJobStatusFilter) => void;
  setUserIdInput: (value: string) => void;
  applyUserIdFilter: (explicitUserId?: string) => void;
  clearFilters: () => void;
  reload: () => Promise<void>;
  loadMore: () => Promise<void>;
  inspectJob: (jobId: string) => Promise<void>;
  closeInspector: () => void;
  cancelAnyJob: (jobId: string) => Promise<void>;
}

export function useAdminJobs(initialUserId = ""): UseAdminJobsResult {
  const { user: currentAuthUser } = useAuth();

  const normalizedInitial = isValidUuidFilter(initialUserId)
    ? initialUserId.trim()
    : "";

  const [statusFilter, setStatusFilter] = useState<AdminJobStatusFilter>("all");
  const [userIdInput, setUserIdInputState] = useState(normalizedInitial);
  const [appliedUserId, setAppliedUserId] = useState(normalizedInitial);
  const [userIdValidationError, setUserIdValidationError] = useState<
    string | null
  >(null);

  useEffect(() => {
    setUserIdInputState(normalizedInitial);
    setAppliedUserId(normalizedInitial);
    setUserIdValidationError(null);
  }, [normalizedInitial]);

  const [jobs, setJobs] = useState<Job[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [isLoadingSelectedJob, setIsLoadingSelectedJob] = useState(false);
  const [cancellingJobId, setCancellingJobId] = useState<string | null>(null);

  const listSeqRef = useRef(0);

  const reload = useCallback(async () => {
    const seq = ++listSeqRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const page = await adminListJobs({
        limit: JOBS_PAGE_LIMIT,
        userId: appliedUserId || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
      });
      if (seq !== listSeqRef.current) return;
      setJobs(page.items);
      setNextCursor(page.next_cursor);
    } catch (err) {
      if (seq !== listSeqRef.current) return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải được danh sách job toàn hệ thống.";
      setError(msg);
    } finally {
      if (seq === listSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [appliedUserId, statusFilter]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || isLoading || isLoadingMore) return;
    const seq = listSeqRef.current;
    setIsLoadingMore(true);
    setError(null);

    try {
      const page = await adminListJobs({
        limit: JOBS_PAGE_LIMIT,
        cursor: nextCursor,
        userId: appliedUserId || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
      });
      if (seq !== listSeqRef.current) return;
      setJobs((prev) => mergeCursorJobPages(prev, page.items));
      setNextCursor(page.next_cursor);
    } catch (err) {
      if (seq !== listSeqRef.current) return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải thêm được danh sách job.";
      setError(msg);
    } finally {
      if (seq === listSeqRef.current) {
        setIsLoadingMore(false);
      }
    }
  }, [appliedUserId, isLoading, isLoadingMore, nextCursor, statusFilter]);

  const setUserIdInput = useCallback((value: string) => {
    setUserIdInputState(value);
    setUserIdValidationError(null);
  }, []);

  const applyUserIdFilter = useCallback(
    (explicitUserId?: string) => {
      const raw = (explicitUserId ?? userIdInput).trim();
      if (!isValidUuidFilter(raw)) {
        setUserIdValidationError(
          "Mã người dùng (user_id) phải đúng định dạng UUID chuẩn.",
        );
        return;
      }
      setUserIdValidationError(null);
      setUserIdInputState(raw);
      setAppliedUserId(raw);
    },
    [userIdInput],
  );

  const clearFilters = useCallback(() => {
    setStatusFilter("all");
    setUserIdInputState("");
    setAppliedUserId("");
    setUserIdValidationError(null);
  }, []);

  const inspectJob = useCallback(async (jobId: string) => {
    setIsLoadingSelectedJob(true);
    try {
      const detail = await adminGetJob(jobId);
      setSelectedJob((prev) => mergeRefreshedJobRead(prev, detail));
      setJobs((prev) => upsertJobInList(prev, detail));
    } catch (err) {
      const info = describeCreateJobError(err);
      toast.error("Không tải được chi tiết job", {
        description: info.detail,
      });
    } finally {
      setIsLoadingSelectedJob(false);
    }
  }, []);

  const closeInspector = useCallback(() => {
    setSelectedJob(null);
  }, []);

  const cancelAnyJob = useCallback(
    async (jobId: string) => {
      if (cancellingJobId) return;
      setCancellingJobId(jobId);

      try {
        const cancelled = await adminCancelJob(jobId);
        setJobs((prev) => upsertJobInList(prev, cancelled));
        setSelectedJob((prev) =>
          prev && prev.id === cancelled.id
            ? mergeRefreshedJobRead(prev, cancelled)
            : prev,
        );
        if (currentAuthUser?.id === cancelled.user_id) {
          triggerCreditBalanceRefresh();
        }
        toast.success("Quản trị viên đã huỷ job", {
          description: `Job #${cancelled.id.slice(0, 8)} đã chuyển sang cancelled và hoàn credit cho chủ sở hữu.`,
        });
      } catch (err) {
        const info = describeCreateJobError(err);
        toast.error(info.title, { description: info.detail });
      } finally {
        setCancellingJobId(null);
      }
    },
    [cancellingJobId, currentAuthUser?.id],
  );

  return {
    statusFilter,
    userIdInput,
    appliedUserId,
    userIdValidationError,
    jobs,
    nextCursor,
    isLoading,
    isLoadingMore,
    error,
    selectedJob,
    isLoadingSelectedJob,
    cancellingJobId,
    setStatusFilter,
    setUserIdInput,
    applyUserIdFilter,
    clearFilters,
    reload,
    loadMore,
    inspectJob,
    closeInspector,
    cancelAnyJob,
  };
}
