"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Coins,
  ExternalLink,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Shield,
  User as UserIcon,
} from "lucide-react";
import { CreditTransactionList } from "@/components/credits/CreditTransactionList";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Skeleton } from "@/components/ui/Skeleton";
import { Textarea } from "@/components/ui/Textarea";
import { useAdminUsers } from "@/hooks/useAdminUsers";
import type { CreditAdjustDirection } from "@/lib/credits-and-admin";
import { cn, formatCredits, formatDateTime } from "@/lib/utils";
import { MAX_REASON_LENGTH } from "@/lib/validation";

const QUICK_AMOUNTS = [10, 50, 100] as const;

export function AdminUsersView() {
  const amountInputId = useId();
  const reasonInputId = useId();

  const {
    users,
    nextUsersCursor,
    isLoadingUsers,
    isLoadingMoreUsers,
    usersError,
    selectedUser,
    userTransactions,
    nextUserTxCursor,
    isLoadingInspector,
    isLoadingMoreUserTx,
    inspectorError,
    isSubmittingAdjust,
    adjustError,
    reloadUsers,
    loadMoreUsers,
    selectUser,
    loadMoreUserTransactions,
    submitAdjustment,
    clearAdjustError,
  } = useAdminUsers();

  const [direction, setDirection] = useState<CreditAdjustDirection>("grant");
  const [rawAmount, setRawAmount] = useState("20");
  const [reason, setReason] = useState("");

  const parsedMagnitude = /^\d+$/.test(rawAmount.trim())
    ? Number.parseInt(rawAmount.trim(), 10)
    : 0;
  const signedPreview =
    direction === "deduct" ? -parsedMagnitude : parsedMagnitude;
  const projectedBalance = selectedUser
    ? selectedUser.credits_balance + signedPreview
    : null;

  const handleAdjustSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await submitAdjustment({
      direction,
      rawAmount,
      reason,
    });
    if (ok) {
      setReason("");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      <Card className="space-y-4 p-5 lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#f3f4f6]">
              Danh sách tài khoản
            </h2>
            <p className="mt-0.5 text-xs text-[#94a3b8]">
              Chọn một người dùng để kiểm toán và điều chỉnh credit
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isLoadingUsers}
            onClick={() => void reloadUsers()}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoadingUsers ? "animate-spin" : ""}`}
            />
            <span>Làm mới</span>
          </Button>
        </div>

        {isLoadingUsers && users.length === 0 ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-xl border border-[#222736] bg-[#0c0e15] p-3.5"
              >
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3.5 w-28" />
              </div>
            ))}
          </div>
        ) : usersError && users.length === 0 ? (
          <div className="rounded-xl border border-[#f43f5e]/35 bg-[#f43f5e]/10 p-4 text-center text-xs text-[#fda4af]">
            <p className="[overflow-wrap:anywhere]">{usersError}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={() => void reloadUsers()}
            >
              Thử lại
            </Button>
          </div>
        ) : (
          <ul className="space-y-2">
            {users.map((u) => {
              const isSelected = selectedUser?.id === u.id;
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => void selectUser(u.id)}
                    className={cn(
                      "studio-pressable flex w-full min-w-0 items-start justify-between gap-3 rounded-xl border p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b]",
                      isSelected
                        ? "border-[#f59e0b]/50 bg-[#171a24]"
                        : "studio-hover-surface border-[#222736] bg-[#0c0e15]",
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium text-[#f3f4f6] [overflow-wrap:anywhere]">
                          {u.email}
                        </span>
                        {u.role === "admin" ? (
                          <Badge variant="cyan" className="shrink-0">
                            <Shield className="h-3 w-3 shrink-0" />
                            <span>admin</span>
                          </Badge>
                        ) : (
                          <Badge variant="neutral" className="shrink-0">
                            <UserIcon className="h-3 w-3 shrink-0" />
                            <span>user</span>
                          </Badge>
                        )}
                      </div>
                      <p className="font-mono text-[11px] tabular-nums text-[#64748b]">
                        #{u.id.slice(0, 8)} · Tạo {formatDateTime(u.created_at)}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#fbbf24]">
                        {formatCredits(u.credits_balance)}
                      </span>
                      <span className="block text-[11px] text-[#94a3b8]">
                        credits
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {nextUsersCursor && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isLoadingMoreUsers}
            onClick={() => void loadMoreUsers()}
            className="w-full"
          >
            {isLoadingMoreUsers ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Đang tải thêm…</span>
              </>
            ) : (
              <span>Tải thêm người dùng</span>
            )}
          </Button>
        )}
      </Card>

      <div className="space-y-5 lg:col-span-7">
        {isLoadingInspector && !selectedUser ? (
          <Card className="space-y-4 p-6">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </Card>
        ) : inspectorError ? (
          <Card className="p-6 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-[#fda4af]" />
            <p className="mt-2 text-sm text-[#fda4af] [overflow-wrap:anywhere]">
              {inspectorError}
            </p>
          </Card>
        ) : !selectedUser ? (
          <Card className="px-6 py-14 text-center text-sm text-[#94a3b8]">
            Chọn một tài khoản ở cột bên trái để xem số dư và điều chỉnh credit.
          </Card>
        ) : (
          <>
            <Card className="space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#222736] pb-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-[#f3f4f6] [overflow-wrap:anywhere]">
                      {selectedUser.email}
                    </h2>
                    <Badge
                      variant={selectedUser.role === "admin" ? "cyan" : "neutral"}
                    >
                      {selectedUser.role}
                    </Badge>
                  </div>
                  <p className="font-mono text-xs text-[#94a3b8] [overflow-wrap:anywhere]">
                    ID: {selectedUser.id}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="rounded-xl border border-[#222736] bg-[#0c0e15] px-3.5 py-2 text-right">
                    <span className="block text-[11px] text-[#94a3b8]">
                      Số dư hiện tại
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-lg font-bold tabular-nums text-[#fbbf24]">
                      <Coins className="h-4 w-4 shrink-0" />
                      {formatCredits(selectedUser.credits_balance)}
                    </span>
                  </div>

                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/admin/jobs?user_id=${selectedUser.id}`}>
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Xem các job</span>
                    </Link>
                  </Button>
                </div>
              </div>

              <form
                onSubmit={(event) => void handleAdjustSubmit(event)}
                noValidate
                className="space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#f3f4f6]">
                    Điều chỉnh số dư Credit có kiểm toán
                  </h3>
                  <div
                    role="group"
                    aria-label="Chọn hướng điều chỉnh credit"
                    className="inline-flex rounded-lg border border-[#222736] bg-[#0c0e15] p-1"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setDirection("grant");
                        if (adjustError) clearAdjustError();
                      }}
                      className={cn(
                        "studio-pressable inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-medium",
                        direction === "grant"
                          ? "bg-[#10b981]/20 text-[#6ee7b7]"
                          : "text-[#94a3b8]",
                      )}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Cấp thêm</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDirection("deduct");
                        if (adjustError) clearAdjustError();
                      }}
                      className={cn(
                        "studio-pressable inline-flex items-center gap-1 rounded-md px-3 py-1 text-xs font-medium",
                        direction === "deduct"
                          ? "bg-[#f43f5e]/20 text-[#fda4af]"
                          : "text-[#94a3b8]",
                      )}
                    >
                      <Minus className="h-3.5 w-3.5" />
                      <span>Thu hồi</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="space-y-2 sm:col-span-5">
                    <Label htmlFor={amountInputId}>Số lượng credit</Label>
                    <Input
                      id={amountInputId}
                      inputMode="numeric"
                      value={rawAmount}
                      disabled={isSubmittingAdjust}
                      onChange={(event) => {
                        setRawAmount(event.target.value);
                        if (adjustError) clearAdjustError();
                      }}
                      placeholder="Ví dụ: 50"
                      className="font-mono tabular-nums"
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {QUICK_AMOUNTS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={isSubmittingAdjust}
                          onClick={() => {
                            setRawAmount(String(preset));
                            if (adjustError) clearAdjustError();
                          }}
                          className="studio-pressable studio-hover-surface rounded-md border border-[#222736] bg-[#0c0e15] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#cbd5e1]"
                        >
                          {direction === "deduct" ? `-${preset}` : `+${preset}`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col justify-center rounded-xl border border-[#222736] bg-[#0c0e15] px-4 py-3 sm:col-span-7">
                    <span className="text-xs text-[#94a3b8]">
                      Số dư dự kiến sau khi ghi nhận:
                    </span>
                    <span
                      className={cn(
                        "mt-1 font-mono text-lg font-semibold tabular-nums",
                        projectedBalance !== null && projectedBalance < 0
                          ? "text-[#fda4af]"
                          : "text-[#f3f4f6]",
                      )}
                    >
                      {projectedBalance !== null
                        ? `${formatCredits(projectedBalance)} credits`
                        : "—"}
                    </span>
                    {projectedBalance !== null && projectedBalance < 0 && (
                      <span className="mt-0.5 text-[11px] text-[#fda4af]">
                        Số dư không được phép âm theo hợp đồng API.
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={reasonInputId}>
                      Lý do điều chỉnh (bắt buộc lưu audit)
                    </Label>
                    <span className="font-mono text-xs tabular-nums text-[#94a3b8]">
                      {reason.length} / {MAX_REASON_LENGTH}
                    </span>
                  </div>
                  <Textarea
                    id={reasonInputId}
                    rows={3}
                    value={reason}
                    disabled={isSubmittingAdjust}
                    onChange={(event) => {
                      setReason(event.target.value);
                      if (adjustError) clearAdjustError();
                    }}
                    placeholder="Ghi rõ nguyên nhân cấp thêm hoặc thu hồi credit (3–500 ký tự)…"
                    className="min-h-[88px]"
                  />
                </div>

                {adjustError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#f43f5e]/40 bg-[#f43f5e]/10 px-3.5 py-2.5 text-xs text-[#fecdd3] [overflow-wrap:anywhere]"
                  >
                    {adjustError}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant={direction === "deduct" ? "danger" : "primary"}
                    size="md"
                    disabled={
                      isSubmittingAdjust ||
                      (projectedBalance !== null && projectedBalance < 0)
                    }
                  >
                    {isSubmittingAdjust ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Đang ghi nhận…</span>
                      </>
                    ) : direction === "deduct" ? (
                      <span>Xác nhận thu hồi Credit</span>
                    ) : (
                      <span>Xác nhận cấp Credit</span>
                    )}
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="space-y-4 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#f3f4f6]">
                  Sổ giao dịch của {selectedUser.email}
                </h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isLoadingInspector}
                  onClick={() => void selectUser(selectedUser.id)}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      isLoadingInspector ? "animate-spin" : ""
                    }`}
                  />
                  <span>Tải lại</span>
                </Button>
              </div>

              <CreditTransactionList
                items={userTransactions}
                nextCursor={nextUserTxCursor}
                isLoading={isLoadingInspector}
                isLoadingMore={isLoadingMoreUserTx}
                error={null}
                jobHrefBuilder={(tx) =>
                  tx.job_id ? `/admin/jobs?user_id=${tx.user_id}` : null
                }
                onLoadMore={() => void loadMoreUserTransactions()}
              />
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
