"use client";

import { useEffect, useRef, useState } from "react";
import { ApiClientError } from "@/api/client";
import { getJob, type Job } from "@/api/jobs";
import { streamJobEvents } from "@/api/sse";
import { triggerCreditBalanceRefresh } from "@/hooks/useCreditBalance";
import { getAccessToken } from "@/lib/auth-storage";
import { applyIncomingJob, isTerminalJobStatus } from "@/lib/job-state";

export type RealtimeConnectionState =
  | "idle"
  | "connecting"
  | "live"
  | "reconnecting"
  | "polling_fallback"
  | "closed";

export interface UseJobProgressStreamOptions {
  job: Job | null;
  enabled?: boolean;
  onJobUpdate: (updated: Job) => void;
}

const FALLBACK_POLL_INTERVAL_MS = 4_000;

export function useJobProgressStream({
  job,
  enabled = true,
  onJobUpdate,
}: UseJobProgressStreamOptions): RealtimeConnectionState {
  const [connectionState, setConnectionState] =
    useState<RealtimeConnectionState>("idle");

  const latestJobRef = useRef<Job | null>(job);
  latestJobRef.current = job;

  const onUpdateRef = useRef(onJobUpdate);
  onUpdateRef.current = onJobUpdate;

  const jobId = job?.id ?? null;
  const isTerminal = job ? isTerminalJobStatus(job.status) : true;

  useEffect(() => {
    if (!enabled || !jobId || isTerminal) {
      setConnectionState(jobId && isTerminal ? "closed" : "idle");
      return;
    }

    const token = getAccessToken();
    if (!token) {
      setConnectionState("closed");
      return;
    }

    const controller = new AbortController();
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const handleIncoming = (incoming: Job) => {
      const prev = latestJobRef.current;
      const merged = applyIncomingJob(prev, incoming);
      if (merged !== prev) {
        latestJobRef.current = merged;
        onUpdateRef.current(merged);
        if (merged.status === "failed" || merged.status === "cancelled") {
          triggerCreditBalanceRefresh();
        }
      }
      if (isTerminalJobStatus(incoming.status)) {
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        setConnectionState("closed");
      }
    };

    const startPollingFallback = () => {
      if (controller.signal.aborted) return;
      setConnectionState("polling_fallback");
      pollTimer = setInterval(() => {
        if (controller.signal.aborted) return;
        void getJob(jobId)
          .then((fetched) => {
            if (!controller.signal.aborted) {
              handleIncoming(fetched);
            }
          })
          .catch(() => {
            // Keep polling quietly unless aborted or unauthorized (handled globally in client.ts)
          });
      }, FALLBACK_POLL_INTERVAL_MS);
    };

    void streamJobEvents({
      jobId,
      accessToken: token,
      initialJob: latestJobRef.current,
      signal: controller.signal,
      onConnectionChange: (state) => {
        if (!controller.signal.aborted) {
          setConnectionState(state);
        }
      },
      onJobUpdate: (updated) => {
        if (!controller.signal.aborted) {
          handleIncoming(updated);
        }
      },
    }).catch((err: unknown) => {
      if (controller.signal.aborted) return;
      if (
        err instanceof ApiClientError &&
        (err.status === 401 || err.status === 403 || err.status === 404)
      ) {
        setConnectionState("closed");
        return;
      }
      // Fallback to version-guarded GET polling per contracts/realtime.md
      startPollingFallback();
    });

    return () => {
      controller.abort();
      if (pollTimer) {
        clearInterval(pollTimer);
      }
    };
  }, [enabled, isTerminal, jobId]);

  return connectionState;
}
