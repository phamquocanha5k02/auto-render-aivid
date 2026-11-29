"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ApiClientError } from "@/api/client";
import { IdempotencyTracker } from "@/api/idempotency";
import { cancelJob, getJob, type Job } from "@/api/jobs";
import { triggerCreditBalanceRefresh } from "@/hooks/useCreditBalance";
import {
  type RealtimeConnectionState,
  useJobProgressStream,
} from "@/hooks/useJobProgressStream";
import { describeCreateJobError } from "@/lib/create-job-flow";
import {
  mergeRefreshedJobRead,
  retryJobWithIdempotency,
  shouldRefreshCompletedOutputUrl,
} from "@/lib/gallery-and-detail";
import { applyIncomingJob, canCancelJob, canRetryJob } from "@/lib/job-state";

export interface UseJobDetailResult {
  job: Job | null;
  isLoading: boolean;
  notFound: boolean;
  error: string | null;
  connectionState: RealtimeConnectionState;
  isCancelling: boolean;
  isRetrying: boolean;
  isRefreshingUrl: boolean;
  actionError: string | null;
  reload: () => Promise<void>;
  refreshOutputUrl: () => Promise<void>;
  performCancel: () => Promise<void>;
  performRetry: () => Promise<Job | null>;
}

const MIN_AUTO_REFRESH_GAP_MS = 8_000;

export function useJobDetail(jobId: string): UseJobDetailResult {
  const [job, setJob] = useState<Job | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isCancelling, setIsCancelling] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isRefreshingUrl, setIsRefreshingUrl] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const retryTrackerRef = useRef<IdempotencyTracker>(new IdempotencyTracker());
  const lastUrlRefreshMsRef = useRef<number>(0);
  const requestSeqRef = useRef<number>(0);

  const reload = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setIsLoading(true);
    setError(null);
    setNotFound(false);

    try {
      const fetched = await getJob(jobId);
      if (seq !== requestSeqRef.current) return;
      setJob((prev) => mergeRefreshedJobRead(prev, fetched));
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      if (err instanceof ApiClientError && err.status === 404) {
        setNotFound(true);
      } else {
        const msg =
          err instanceof ApiClientError
            ? err.message
            : "Không tải được thông tin chi tiết job.";
        setError(msg);
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [jobId]);

  useEffect(() => {
    setJob(null);
    setActionError(null);
    retryTrackerRef.current.clear();
    void reload();
  }, [reload]);

  const handleStreamUpdate = useCallback((updated: Job) => {
    setJob((prev) => applyIncomingJob(prev, updated));
  }, []);

  const connectionState = useJobProgressStream({
    job,
    enabled: job !== null && job.id === jobId && !notFound && !error,
    onJobUpdate: handleStreamUpdate,
  });

  const refreshOutputUrl = useCallback(async () => {
    if (isRefreshingUrl) return;
    const now = Date.now();
    if (now - lastUrlRefreshMsRef.current < MIN_AUTO_REFRESH_GAP_MS) {
      return;
    }
    lastUrlRefreshMsRef.current = now;
    setIsRefreshingUrl(true);

    try {
      const fetched = await getJob(jobId);
      setJob((prev) => mergeRefreshedJobRead(prev, fetched));
    } catch (err) {
      const info = describeCreateJobError(err);
      toast.error("Không làm mới được liên kết phát video", {
        description: info.detail,
      });
    } finally {
      setIsRefreshingUrl(false);
    }
  }, [isRefreshingUrl, jobId]);

  // Proactively refresh presigned output_url before output_url_expires_at elapses
  useEffect(() => {
    if (!job || job.status !== "completed") return;
    if (shouldRefreshCompletedOutputUrl(job)) {
      void refreshOutputUrl();
      return;
    }
    if (!job.output_url_expires_at) return;
    const expiresMs = Date.parse(job.output_url_expires_at);
    if (Number.isNaN(expiresMs)) return;

    const delayMs = Math.max(1_000, expiresMs - Date.now() - 12_000);
    const timer = window.setTimeout(() => {
      void refreshOutputUrl();
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [job, refreshOutputUrl]);

  const performCancel = useCallback(async () => {
    if (!job || !canCancelJob(job.status) || isCancelling) return;
    setIsCancelling(true);
    setActionError(null);

    try {
      const cancelled = await cancelJob(job.id);
      setJob((prev) => applyIncomingJob(prev, cancelled));
      triggerCreditBalanceRefresh();
      toast.success("Đã huỷ job dựng video", {
        description: "Khoản credit tạm giữ đã được hoàn lại vào tài khoản.",
      });
    } catch (err) {
      const info = describeCreateJobError(err);
      setActionError(info.detail);
      toast.error(info.title, { description: info.detail });
    } finally {
      setIsCancelling(false);
    }
  }, [isCancelling, job]);

  const performRetry = useCallback(async (): Promise<Job | null> => {
    if (!job || !canRetryJob(job.status) || isRetrying) return null;
    setIsRetrying(true);
    setActionError(null);

    try {
      const created = await retryJobWithIdempotency(
        job.id,
        retryTrackerRef.current,
      );
      triggerCreditBalanceRefresh();
      toast.success("Đã tạo bản dựng mới từ job cũ", {
        description: `Đang chuyển sang job mới #${created.id.slice(0, 8)}.`,
      });
      return created;
    } catch (err) {
      const info = describeCreateJobError(err);
      setActionError(info.detail);
      toast.error(info.title, { description: info.detail });
      return null;
    } finally {
      setIsRetrying(false);
    }
  }, [isRetrying, job]);

  return {
    job,
    isLoading,
    notFound,
    error,
    connectionState,
    isCancelling,
    isRetrying,
    isRefreshingUrl,
    actionError,
    reload,
    refreshOutputUrl,
    performCancel,
    performRetry,
  };
}
