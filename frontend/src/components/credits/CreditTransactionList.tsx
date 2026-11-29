"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Loader2,
  ReceiptText,
  RefreshCw,
  Sliders,
} from "lucide-react";
import type { CreditTransaction } from "@/api/credits";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  CREDIT_TX_KIND_LABELS,
  formatSignedCredits,
} from "@/lib/credits-and-admin";
import { cn, formatCredits, formatDateTime } from "@/lib/utils";

export interface CreditTransactionListProps {
  items: CreditTransaction[];
  nextCursor: string | null;
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
  jobHrefBuilder?: (tx: CreditTransaction) => string | null;
  emptyMessage?: string;
  onReload?: () => void;
  onLoadMore: () => void;
}

export function CreditTransactionList({
  items,
  nextCursor,
  isLoading,
  isLoadingMore,
  error,
  jobHrefBuilder,
  emptyMessage = "Chưa phát sinh giao dịch credit nào trên tài khoản này.",
  onReload,
  onLoadMore,
}: CreditTransactionListProps) {
  if (isLoading && items.length === 0) {
    return (
      <div className="space-y-2.5">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-4 rounded-xl border border-[#222736] bg-[#0c0e15] p-4"
          >
            <div className="space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3.5 w-52" />
            </div>
            <div className="space-y-2 text-right">
              <Skeleton className="ml-auto h-5 w-16" />
              <Skeleton className="ml-auto h-3.5 w-24" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error && items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#222736] bg-[#0c0e15] px-5 py-12 text-center">
        <AlertCircle className="h-7 w-7 text-[#fda4af]" />
        <p className="mt-2.5 text-sm font-medium text-[#f3f4f6]">
          Không đọc được sổ giao dịch
        </p>
        <p className="mt-1 max-w-md text-xs text-[#94a3b8] [overflow-wrap:anywhere]">
          {error}
        </p>
        {onReload && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={onReload}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Thử tải lại</span>
          </Button>
        )}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-[#222736] bg-[#0c0e15] px-5 py-12 text-center">
        <ReceiptText className="h-7 w-7 text-[#64748b]" />
        <p className="mt-2.5 text-xs leading-relaxed text-[#94a3b8]">
          {emptyMessage}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-2.5">
        {items.map((tx) => {
          const isPositive = tx.amount > 0;
          const jobLink = jobHrefBuilder ? jobHrefBuilder(tx) : null;

          return (
            <li
              key={tx.id}
              className="flex flex-col gap-3 rounded-xl border border-[#222736] bg-[#0c0e15] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={cn(
                    "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
                    tx.kind === "reserve"
                      ? "border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fbbf24]"
                      : tx.kind === "refund"
                        ? "border-[#22d3ee]/35 bg-[#22d3ee]/12 text-[#67e8f9]"
                        : isPositive
                          ? "border-[#10b981]/35 bg-[#10b981]/12 text-[#6ee7b7]"
                          : "border-[#f43f5e]/35 bg-[#f43f5e]/12 text-[#fda4af]",
                  )}
                >
                  {tx.kind === "adjustment" ? (
                    <Sliders className="h-4 w-4" />
                  ) : isPositive ? (
                    <ArrowUpRight className="h-4 w-4" />
                  ) : (
                    <ArrowDownRight className="h-4 w-4" />
                  )}
                </span>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-[#f3f4f6]">
                      {CREDIT_TX_KIND_LABELS[tx.kind]}
                    </span>
                    <Badge
                      variant={
                        tx.kind === "reserve"
                          ? "amber"
                          : tx.kind === "refund"
                            ? "cyan"
                            : isPositive
                              ? "success"
                              : "danger"
                      }
                      className="shrink-0 whitespace-nowrap"
                    >
                      {tx.kind}
                    </Badge>
                  </div>

                  {tx.reason && (
                    <p className="text-xs leading-relaxed text-[#cbd5e1] [overflow-wrap:anywhere]">
                      Lý do: {tx.reason}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tabular-nums text-[#64748b]">
                    <span>{formatDateTime(tx.created_at)}</span>
                    {tx.job_id && (
                      <span>
                        {jobLink ? (
                          <Link
                            href={jobLink}
                            className="text-[#fbbf24] underline underline-offset-4"
                          >
                            Job #{tx.job_id.slice(0, 8)}
                          </Link>
                        ) : (
                          <>Job #{tx.job_id.slice(0, 8)}</>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-baseline justify-between gap-4 border-t border-[#222736] pt-2.5 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                <span
                  className={cn(
                    "font-mono text-base font-semibold tabular-nums",
                    isPositive ? "text-[#6ee7b7]" : "text-[#fbbf24]",
                  )}
                >
                  {formatSignedCredits(tx.amount)}
                </span>
                <span className="font-mono text-xs tabular-nums text-[#94a3b8]">
                  Số dư sau: {formatCredits(tx.balance_after)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      {nextCursor && (
        <div className="flex justify-center pt-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={isLoadingMore}
            onClick={onLoadMore}
          >
            {isLoadingMore ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Đang tải giao dịch cũ hơn…</span>
              </>
            ) : (
              <span>Tải thêm giao dịch cũ hơn</span>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
