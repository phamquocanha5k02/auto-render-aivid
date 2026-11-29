"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { IdempotencyTracker } from "@/api/idempotency";
import type { Job } from "@/api/jobs";
import { triggerCreditBalanceRefresh } from "@/hooks/useCreditBalance";
import {
  buildCreateJobPayload,
  type CreateJobErrorPresentation,
  describeCreateJobError,
  type JobMode,
  submitCreateJobWithIdempotency,
} from "@/lib/create-job-flow";

export interface SubmitVideoJobParams {
  mode: JobMode;
  prompt: string;
  inputImageKey: string | null;
}

export interface UseCreateVideoJobResult {
  isSubmitting: boolean;
  submitError: CreateJobErrorPresentation | null;
  cooldownSeconds: number;
  recentJobs: Job[];
  submitJob: (params: SubmitVideoJobParams) => Promise<Job | null>;
  clearSubmitError: () => void;
}

export function useCreateVideoJob(): UseCreateVideoJobResult {
  const trackerRef = useRef<IdempotencyTracker>(new IdempotencyTracker());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] =
    useState<CreateJobErrorPresentation | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [recentJobs, setRecentJobs] = useState<Job[]>([]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [cooldownSeconds]);

  const clearSubmitError = useCallback(() => {
    setSubmitError(null);
  }, []);

  const submitJob = useCallback(
    async (params: SubmitVideoJobParams): Promise<Job | null> => {
      if (isSubmitting || cooldownSeconds > 0) return null;

      const built = buildCreateJobPayload(params);
      if (!built.ok) {
        setSubmitError({
          kind: "validation",
          title: "Kiểm tra lại thông tin đầu vào",
          detail: built.error,
          retryAfterSeconds: null,
          preserveIdempotencyKey: false,
        });
        return null;
      }

      setIsSubmitting(true);
      setSubmitError(null);

      try {
        const created = await submitCreateJobWithIdempotency(
          built.payload,
          trackerRef.current,
        );

        setRecentJobs((prev) => {
          const withoutDuplicate = prev.filter((item) => item.id !== created.id);
          return [created, ...withoutDuplicate].slice(0, 5);
        });

        triggerCreditBalanceRefresh();
        toast.success("Đã đưa job tạo video vào hàng đợi", {
          description: `Mã job #${created.id.slice(0, 8)} đang ở trạng thái queued.`,
        });
        return created;
      } catch (err) {
        const presentation = describeCreateJobError(err);
        setSubmitError(presentation);
        if (
          presentation.retryAfterSeconds !== null &&
          presentation.retryAfterSeconds > 0
        ) {
          setCooldownSeconds(presentation.retryAfterSeconds);
        }
        toast.error(presentation.title, {
          description: presentation.detail,
        });
        return null;
      } finally {
        setIsSubmitting(false);
      }
    },
    [cooldownSeconds, isSubmitting],
  );

  return {
    isSubmitting,
    submitError,
    cooldownSeconds,
    recentJobs,
    submitJob,
    clearSubmitError,
  };
}
