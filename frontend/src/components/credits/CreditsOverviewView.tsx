"use client";

import Link from "next/link";
import { Coins, Plus, RefreshCw } from "lucide-react";
import { CreditTransactionList } from "@/components/credits/CreditTransactionList";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useCreditBalance } from "@/hooks/useCreditBalance";
import { useCreditLedger } from "@/hooks/useCreditLedger";
import { formatCredits } from "@/lib/utils";

export function CreditsOverviewView() {
  const {
    balance,
    isLoading: isLoadingBalance,
    error: balanceError,
    refresh: refreshBalance,
  } = useCreditBalance();

  const ledger = useCreditLedger();

  const handleRefreshAll = () => {
    void refreshBalance();
    void ledger.reload();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#94a3b8]">
                Số dư khả dụng hiện tại
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRefreshAll}
                disabled={isLoadingBalance || ledger.isLoading}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    isLoadingBalance || ledger.isLoading ? "animate-spin" : ""
                  }`}
                />
                <span>Đồng bộ</span>
              </Button>
            </div>

            <div className="mt-3">
              {isLoadingBalance && balance === null ? (
                <Skeleton className="h-10 w-36" />
              ) : balanceError ? (
                <p className="text-xs text-[#fda4af] [overflow-wrap:anywhere]">
                  {balanceError}
                </p>
              ) : (
                <div className="flex items-baseline gap-2.5">
                  <Coins className="h-5 w-5 shrink-0 self-center text-[#fbbf24]" />
                  <span className="font-mono text-3xl font-bold tabular-nums text-[#f3f4f6]">
                    {balance !== null ? formatCredits(balance) : "—"}
                  </span>
                  <span className="text-sm text-[#94a3b8]">credits</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 pt-2">
            <Button asChild variant="primary" size="md" className="w-full sm:w-auto">
              <Link href="/create">
                <Plus className="h-4 w-4" />
                <span>Tạo video mới</span>
              </Link>
            </Button>
          </div>
        </Card>

        <Card className="p-5 sm:p-6 lg:col-span-7">
          <h2 className="text-sm font-semibold text-[#f3f4f6]">
            Quy tắc hạch toán sổ cái
          </h2>
          <dl className="mt-3.5 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-[#222736] bg-[#0c0e15] p-3.5">
              <dt className="font-semibold text-[#fbbf24]">Tạm giữ (reserve)</dt>
              <dd className="mt-1 leading-relaxed text-[#94a3b8]">
                Khấu trừ nguyên tử ngay khi job mới hoặc job retry được đưa vào hàng đợi.
              </dd>
            </div>
            <div className="rounded-xl border border-[#222736] bg-[#0c0e15] p-3.5">
              <dt className="font-semibold text-[#67e8f9]">Hoàn trả (refund)</dt>
              <dd className="mt-1 leading-relaxed text-[#94a3b8]">
                Tự động cộng hoàn lại đúng một lần nếu job kết thúc ở <code className="text-[#cbd5e1]">failed</code> hoặc <code className="text-[#cbd5e1]">cancelled</code>.
              </dd>
            </div>
            <div className="rounded-xl border border-[#222736] bg-[#0c0e15] p-3.5">
              <dt className="font-semibold text-[#6ee7b7]">Điều chỉnh (adjustment)</dt>
              <dd className="mt-1 leading-relaxed text-[#94a3b8]">
                Quản trị viên cấp thêm hoặc thu hồi kèm lý do kiểm toán minh bạch.
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#f3f4f6]">
              Lịch sử biến động Credit
            </h2>
            <p className="mt-0.5 text-xs text-[#94a3b8]">
              Sắp xếp từ giao dịch mới nhất xuống cũ nhất theo sổ cái máy chủ
            </p>
          </div>
          <span className="font-mono text-xs tabular-nums text-[#94a3b8]">
            Đã tải {ledger.items.length} mục
          </span>
        </div>

        <CreditTransactionList
          items={ledger.items}
          nextCursor={ledger.nextCursor}
          isLoading={ledger.isLoading}
          isLoadingMore={ledger.isLoadingMore}
          error={ledger.error}
          jobHrefBuilder={(tx) => (tx.job_id ? `/jobs/${tx.job_id}` : null)}
          onReload={() => void ledger.reload()}
          onLoadMore={() => void ledger.loadMore()}
        />
      </Card>
    </div>
  );
}
