"use client";

import Link from "next/link";
import { Coins, RefreshCw, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import type { JobMode } from "@/lib/create-job-flow";
import { formatCredits } from "@/lib/utils";

export interface CreditSummaryPanelProps {
  mode: JobMode;
  balance: number | null;
  isLoadingBalance: boolean;
  balanceError: string | null;
  onRefreshBalance: () => void;
}

export function CreditSummaryPanel({
  mode,
  balance,
  isLoadingBalance,
  balanceError,
  onRefreshBalance,
}: CreditSummaryPanelProps) {
  const isZeroBalance = balance !== null && balance <= 0;

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#f3f4f6]">
              Số dư & tạm giữ Credit
            </h2>
            <p className="mt-0.5 text-xs text-[#94a3b8]">
              Cập nhật trực tiếp theo tài khoản hiện tại
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={onRefreshBalance}
            disabled={isLoadingBalance}
            aria-label="Làm mới số dư credit"
            title="Làm mới số dư credit"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoadingBalance ? "animate-spin" : ""}`}
            />
          </Button>
        </div>

        <div className="mt-4 rounded-xl border border-[#222736] bg-[#0c0e15] p-4">
          {isLoadingBalance && balance === null ? (
            <div className="space-y-2">
              <Skeleton className="h-7 w-28" />
              <Skeleton className="h-4 w-44" />
            </div>
          ) : balanceError ? (
            <div className="space-y-2">
              <p className="text-xs leading-relaxed text-[#cbd5e1]">
                Chưa đọc được số dư trực tiếp ({balanceError}). Máy chủ vẫn tự kiểm tra hạn mức nguyên tử khi bạn bấm tạo video.
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onRefreshBalance}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Thử tải lại</span>
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <Coins className="h-4 w-4 shrink-0 self-center text-[#fbbf24]" />
                <span className="font-mono text-2xl font-semibold tabular-nums text-[#f3f4f6]">
                  {balance !== null ? formatCredits(balance) : "—"}
                </span>
                <span className="text-xs text-[#94a3b8]">credits khả dụng</span>
              </div>
              {isZeroBalance && (
                <Badge variant="danger" className="shrink-0">
                  Hết số dư
                </Badge>
              )}
            </div>
          )}

          <div className="mt-3.5 border-t border-[#222736] pt-3 text-xs leading-relaxed text-[#94a3b8]">
            <p>
              Mức credit tạm giữ mỗi lượt dựng do chính sách máy chủ quyết định và trừ nguyên tử ngay khi xếp hàng job.
            </p>
          </div>
        </div>

        <ul className="mt-4 space-y-2 text-xs leading-relaxed text-[#94a3b8]">
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#10b981]" />
            <span>
              Nếu job rơi vào trạng thái <code className="text-[#cbd5e1]">failed</code> hoặc{" "}
              <code className="text-[#cbd5e1]">cancelled</code>, hệ thống tự động hoàn lại khoản credit đã tạm giữ đúng một lần.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22d3ee]" />
            <span>
              Mỗi thao tác gửi kèm <code className="text-[#cbd5e1]">Idempotency-Key</code> chống trừ trùng khi mạng chập chờn.
            </span>
          </li>
        </ul>

        <div className="mt-4 pt-1">
          <Link
            href="/credits"
            className="text-xs font-medium text-[#fbbf24] underline-offset-4 hover:underline"
          >
            Xem chi tiết số dư & lịch sử giao dịch
          </Link>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-[#94a3b8]" />
          <h2 className="text-sm font-semibold text-[#f3f4f6]">
            Thông số phiên dựng hiện tại
          </h2>
        </div>

        <dl className="mt-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-3 border-b border-[#222736] pb-2">
            <dt className="text-[#94a3b8]">Chế độ đầu vào</dt>
            <dd className="font-mono text-[#f3f4f6]">
              {mode === "text_to_video" ? "text_to_video" : "image_to_video"}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-[#222736] pb-2">
            <dt className="text-[#94a3b8]">Độ dài kịch bản</dt>
            <dd className="font-mono tabular-nums text-[#cbd5e1]">1 – 2.000 ký tự</dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-[#222736] pb-2">
            <dt className="text-[#94a3b8]">Chuẩn ảnh hỗ trợ</dt>
            <dd className="font-mono tabular-nums text-[#cbd5e1]">
              JPEG / PNG / WebP ≤ 10 MiB
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-[#94a3b8]">Engine & khung hình</dt>
            <dd className="text-right text-[#cbd5e1]">Theo cấu hình máy chủ</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
