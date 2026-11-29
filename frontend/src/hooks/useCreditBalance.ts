"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "@/api/client";
import { getCreditBalance } from "@/api/credits";
import { useAuth } from "@/hooks/useAuth";

const CREDIT_REFRESH_EVENT = "studio:credits-changed";

export function triggerCreditBalanceRefresh(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CREDIT_REFRESH_EVENT));
  }
}

export interface UseCreditBalanceResult {
  balance: number | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useCreditBalance(): UseCreditBalanceResult {
  const { status } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (status !== "authenticated") {
      setBalance(null);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await getCreditBalance();
      setBalance(res.balance);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : "Không tải được số dư credit.";
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const handler = () => {
      void refresh();
    };
    window.addEventListener(CREDIT_REFRESH_EVENT, handler);
    return () => {
      window.removeEventListener(CREDIT_REFRESH_EVENT, handler);
    };
  }, [refresh]);

  return { balance, isLoading, error, refresh };
}
