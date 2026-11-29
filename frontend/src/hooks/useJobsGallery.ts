"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError } from "@/api/client";
import { type Job, type JobStatus, listJobs } from "@/api/jobs";
import { streamJobEvents } from "@/api/sse";
import { triggerCreditBalanceRefresh } from "@/hooks/useCreditBalance";
import { getAccessToken } from "@/lib/auth-storage";
import {
  mergeCursorJobPages,
  upsertJobInList,
} from "@/lib/gallery-and-detail";
import { isTerminalJobStatus } from "@/lib/job-state";

export type GalleryStatusFilter = "all" | JobStatus;

const PAGE_LIMIT = 12;
const MAX_CONCURRENT_GALLERY_STREAMS = 3;

export interface UseJobsGalleryResult {
  statusFilter: GalleryStatusFilter;
  items: Job[];
  nextCursor: string | null;
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
  setStatusFilter: (next: GalleryStatusFilter) => void;
  reload: () => Promise<void>;
  loadMore: () => Promise<void>;
}

export function useJobsGallery(): UseJobsGalleryResult {
  const [statusFilter, setStatusFilterState] =
    useState<GalleryStatusFilter>("all");
  const [items, setItems] = useState<Job[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestSeqRef = useRef(0);

  const reload = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const page = await listJobs({
        limit: PAGE_LIMIT,
        status: statusFilter === "all" ? undefined : statusFilter,
      });
      if (seq !== requestSeqRef.current) return;
      setItems(page.items);
      setNextCursor(page.next_cursor);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải được danh sách video.";
      setError(msg);
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [statusFilter]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || isLoading || isLoadingMore) return;
    const seq = requestSeqRef.current;
    setIsLoadingMore(true);
    setError(null);

    try {
      const page = await listJobs({
        limit: PAGE_LIMIT,
        cursor: nextCursor,
        status: statusFilter === "all" ? undefined : statusFilter,
      });
      if (seq !== requestSeqRef.current) return;
      setItems((prev) => mergeCursorJobPages(prev, page.items));
      setNextCursor(page.next_cursor);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải thêm được danh sách video.";
      setError(msg);
    } finally {
      if (seq === requestSeqRef.current) {
        setIsLoadingMore(false);
      }
    }
  }, [isLoading, isLoadingMore, nextCursor, statusFilter]);

  const setStatusFilter = useCallback((next: GalleryStatusFilter) => {
    setStatusFilterState(next);
  }, []);

  // Track up to MAX_CONCURRENT_GALLERY_STREAMS non-terminal jobs live via SSE
  const activeStreamKey = useMemo(() => {
    return items
      .filter((job) => !isTerminalJobStatus(job.status))
      .slice(0, MAX_CONCURRENT_GALLERY_STREAMS)
      .map((job) => job.id)
      .join(",");
  }, [items]);

  const itemsRef = useRef<Job[]>(items);
  itemsRef.current = items;

  useEffect(() => {
    if (!activeStreamKey) return;
    const token = getAccessToken();
    if (!token) return;

    const jobIds = activeStreamKey.split(",").filter(Boolean);
    const controllers = jobIds.map((jobId) => {
      const controller = new AbortController();
      const seed = itemsRef.current.find((item) => item.id === jobId) ?? null;

      void streamJobEvents({
        jobId,
        accessToken: token,
        initialJob: seed,
        signal: controller.signal,
        onJobUpdate: (updated) => {
          if (controller.signal.aborted) return;
          setItems((prev) => upsertJobInList(prev, updated));
          if (updated.status === "failed" || updated.status === "cancelled") {
            triggerCreditBalanceRefresh();
          }
        },
      }).catch(() => {
        // Individual card SSE drop fails gracefully; user can open detail or reload gallery.
      });

      return controller;
    });

    return () => {
      for (const ctrl of controllers) {
        ctrl.abort();
      }
    };
  }, [activeStreamKey]);

  return {
    statusFilter,
    items,
    nextCursor,
    isLoading,
    isLoadingMore,
    error,
    setStatusFilter,
    reload,
    loadMore,
  };
}
