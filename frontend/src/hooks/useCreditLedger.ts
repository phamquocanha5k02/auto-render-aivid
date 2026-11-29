"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiClientError } from "@/api/client";
import {
  type CreditTransaction,
  listCreditTransactions,
} from "@/api/credits";
import { mergeUniqueById } from "@/lib/credits-and-admin";

const PAGE_LIMIT = 15;
const CREDIT_REFRESH_EVENT = "studio:credits-changed";

export interface UseCreditLedgerResult {
  items: CreditTransaction[];
  nextCursor: string | null;
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
  reload: () => Promise<void>;
  loadMore: () => Promise<void>;
}

export function useCreditLedger(): UseCreditLedgerResult {
  const [items, setItems] = useState<CreditTransaction[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seqRef = useRef(0);

  const reload = useCallback(async () => {
    const seq = ++seqRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const page = await listCreditTransactions({ limit: PAGE_LIMIT });
      if (seq !== seqRef.current) return;
      setItems(page.items);
      setNextCursor(page.next_cursor);
    } catch (err) {
      if (seq !== seqRef.current) return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải được lịch sử giao dịch credit.";
      setError(msg);
    } finally {
      if (seq === seqRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const onCreditsChanged = () => {
      void reload();
    };
    window.addEventListener(CREDIT_REFRESH_EVENT, onCreditsChanged);
    return () => {
      window.removeEventListener(CREDIT_REFRESH_EVENT, onCreditsChanged);
    };
  }, [reload]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || isLoading || isLoadingMore) return;
    const seq = seqRef.current;
    setIsLoadingMore(true);
    setError(null);

    try {
      const page = await listCreditTransactions({
        limit: PAGE_LIMIT,
        cursor: nextCursor,
      });
      if (seq !== seqRef.current) return;
      setItems((prev) => mergeUniqueById(prev, page.items));
      setNextCursor(page.next_cursor);
    } catch (err) {
      if (seq !== seqRef.current) return;
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải thêm được lịch sử giao dịch.";
      setError(msg);
    } finally {
      if (seq === seqRef.current) {
        setIsLoadingMore(false);
      }
    }
  }, [isLoading, isLoadingMore, nextCursor]);

  return {
    items,
    nextCursor,
    isLoading,
    isLoadingMore,
    error,
    reload,
    loadMore,
  };
}
