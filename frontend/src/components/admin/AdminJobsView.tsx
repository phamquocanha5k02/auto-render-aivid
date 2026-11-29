"use client";

import { useId } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertCircle,
  Ban,
  Eye,
  Filter,
  ListVideo,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import { JobProgressBar } from "@/components/jobs/JobProgressBar";
import { JobStatusBadge } from "@/components/jobs/JobStatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  type AdminJobStatusFilter,
  useAdminJobs,
} from "@/hooks/useAdminJobs";
import { describeJobErrorCode } from "@/lib/gallery-and-detail";
import {
  canCancelJob,
  JOB_MODE_LABELS,
  JOB_STATUS_LABELS,
} from "@/lib/job-state";
import { cn, formatDateTime } from "@/lib/utils";

const STATUS_FILTERS: readonly { value: AdminJobStatusFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "processing", label: JOB_STATUS_LABELS.processing },
  { value: "queued", label: JOB_STATUS_LABELS.queued },
  { value: "completed", label: JOB_STATUS_LABELS.completed },
  { value: "failed", label: JOB_STATUS_LABELS.failed },
  { value: "cancelled", label: JOB_STATUS_LABELS.cancelled },
];

export interface AdminJobsViewProps {
  initialUserId?: string;
}

export function AdminJobsView({ initialUserId = "" }: AdminJobsViewProps) {
  const userFilterId = useId();
  const {
    statusFilter,
    userIdInput,
    appliedUserId,
    userIdValidationError,
    jobs,
    nextCursor,
    isLoading,
    isLoadingMore,
    error,
    selectedJob,
    isLoadingSelectedJob,
    cancellingJobId,
    setStatusFilter,
    setUserIdInput,
    applyUserIdFilter,
    clearFilters,
    reload,
    loadMore,
    inspectJob,
    closeInspector,
    cancelAnyJob,
  } = useAdminJobs(initialUserId);

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            applyUserIdFilter();
          }}
          noValidate
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor={userFilterId}>Lọc theo mã người dùng (UUID)</Label>
            <Input
              id={userFilterId}
              value={userIdInput}
              onChange={(event) => setUserIdInput(event.target.value)}
              placeholder="Nhập UUID tài khoản hoặc bấm chọn từ danh sách job…"
              className="font-mono text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="secondary" size="md">
              <Filter className="h-3.5 w-3.5" />
              <span>Áp dụng lọc</span>
            </Button>

            {(appliedUserId || statusFilter !== "all") && (
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={clearFilters}
              >
                <X className="h-3.5 w-3.5" />
                <span>Xoá bộ lọc</span>
              </Button>
            )}

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isLoading}
              onClick={() => void reload()}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              />
              <span>Làm mới</span>
            </Button>
          </div>
        </form>

        {userIdValidationError && (
          <p role="alert" className="text-xs text-[#fda4af]">
            {userIdValidationError}
          </p>
        )}

        <div
          role="group"
          aria-label="Lọc trạng thái toàn hệ thống"
          className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-[#222736] bg-[#0c0e15] p-1.5 [touch-action:pan-x]"
        >
          {STATUS_FILTERS.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={cn(
                  "studio-pressable shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium",
                  active
                    ? "bg-[#f59e0b] font-semibold text-[#090a0f]"
                    : "studio-hover-surface text-[#94a3b8]",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </Card>

      {isLoading && jobs.length === 0 ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <Card key={idx} className="space-y-3 p-4">
              <div className="flex justify-between gap-3">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-5 w-24" />
              </div>
              <Skeleton className="h-4 w-full" />
            </Card>
          ))}
        </div>
      ) : error && jobs.length === 0 ? (
        <Card className="px-6 py-14 text-center">
          <AlertCircle className="mx-auto h-7 w-7 text-[#fda4af]" />
          <p className="mt-2.5 text-sm font-medium text-[#f3f4f6]">
            Không tải được hàng đợi hệ thống
          </p>
          <p className="mt-1 text-xs text-[#94a3b8] [overflow-wrap:anywhere]">
            {error}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={() => void reload()}
          >
            Thử lại
          </Button>
        </Card>
      ) : jobs.length === 0 ? (
        <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <ListVideo className="h-8 w-8 text-[#64748b]" />
          <h2 className="mt-3 text-base font-semibold text-[#f3f4f6]">
            Không tìm thấy job nào khớp điều kiện lọc
          </h2>
          <p className="mt-1 text-xs text-[#94a3b8]">
            Thử xoá bộ lọc trạng thái hoặc mã người dùng để xem toàn bộ hàng đợi.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {jobs.map((job) => {
            const isCancellingThis = cancellingJobId === job.id;
            return (
              <Card
                key={job.id}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5"
              >
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      title={job.id}
                      className="font-mono text-xs font-semibold tabular-nums text-[#f3f4f6]"
                    >
                      #{job.id.slice(0, 8)}
                    </span>
                    <JobStatusBadge status={job.status} />
                    <Badge variant="neutral" className="shrink-0">
                      {JOB_MODE_LABELS[job.mode]}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => applyUserIdFilter(job.user_id)}
                      title={`Lọc các job của user ${job.user_id}`}
                      className="font-mono text-[11px] text-[#67e8f9] underline-offset-4 hover:underline"
                    >
                      user #{job.user_id.slice(0, 8)}
                    </button>
                  </div>

                  <p
                    title={job.prompt}
                    className="line-clamp-2 text-sm leading-relaxed text-[#e2e8f0] [overflow-wrap:anywhere]"
                  >
                    {job.prompt}
                  </p>

                  {(job.status === "queued" || job.status === "processing") && (
                    <div className="max-w-sm">
                      <JobProgressBar
                        progress={job.progress}
                        status={job.status}
                        showLabel={false}
                      />
                    </div>
                  )}

                  <p className="font-mono text-[11px] tabular-nums text-[#64748b]">
                    Tạo lúc {formatDateTime(job.created_at)} · engine: {job.provider} · v{job.version}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void inspectJob(job.id)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Chi tiết</span>
                  </Button>

                  {canCancelJob(job.status) && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={Boolean(cancellingJobId)}
                      onClick={() => void cancelAnyJob(job.id)}
                    >
                      {isCancellingThis ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Ban className="h-3.5 w-3.5" />
                      )}
                      <span>Huỷ job</span>
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}

          {nextCursor && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={isLoadingMore}
                onClick={() => void loadMore()}
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang tải trang tiếp theo…</span>
                  </>
                ) : (
                  <span>Tải thêm job cũ hơn</span>
                )}
              </Button>
            </div>
          )}
        </div>
      )}

      <Dialog.Root
        open={Boolean(selectedJob) || isLoadingSelectedJob}
        onOpenChange={(open) => {
          if (!open) closeInspector();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-50 max-h-[88dvh] w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-[#222736] bg-[#11131a] p-5 text-[#f3f4f6] shadow-xl focus:outline-none sm:p-6"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#222736] pb-3.5">
              <Dialog.Title className="text-base font-semibold">
                Kiểm tra chi tiết Job hệ thống
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Đóng cửa sổ chi tiết"
                >
                  <X className="h-4 w-4" />
                </Button>
              </Dialog.Close>
            </div>

            {isLoadingSelectedJob && !selectedJob ? (
              <div className="space-y-3 py-6">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-32 w-full" />
              </div>
            ) : selectedJob ? (
              <div className="mt-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <JobStatusBadge status={selectedJob.status} />
                  <span className="font-mono text-xs tabular-nums text-[#94a3b8]">
                    Phiên bản v{selectedJob.version} · {selectedJob.provider}
                  </span>
                </div>

                {selectedJob.status === "completed" && selectedJob.output_url && (
                  <div className="overflow-hidden rounded-xl border border-[#222736] bg-black">
                    <video
                      src={selectedJob.output_url}
                      controls
                      playsInline
                      preload="metadata"
                      className="aspect-video w-full object-contain"
                    />
                  </div>
                )}

                {selectedJob.status === "failed" && (
                  <div className="rounded-xl border border-[#f43f5e]/35 bg-[#f43f5e]/10 p-3.5 text-xs text-[#fecdd3]">
                    {describeJobErrorCode(selectedJob.error_code)}
                  </div>
                )}

                <div className="rounded-xl border border-[#222736] bg-[#0c0e15] p-4">
                  <span className="block text-xs font-medium text-[#94a3b8]">
                    Kịch bản đầu vào
                  </span>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[#f3f4f6] [overflow-wrap:anywhere]">
                    {selectedJob.prompt}
                  </p>
                </div>

                <dl className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
                  <div className="rounded-lg border border-[#222736] bg-[#0c0e15] p-3">
                    <dt className="text-[#94a3b8]">Mã Job</dt>
                    <dd className="mt-0.5 font-mono text-[#e2e8f0] [overflow-wrap:anywhere]">
                      {selectedJob.id}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-[#222736] bg-[#0c0e15] p-3">
                    <dt className="text-[#94a3b8]">Mã chủ sở hữu (user_id)</dt>
                    <dd className="mt-0.5 font-mono text-[#e2e8f0] [overflow-wrap:anywhere]">
                      {selectedJob.user_id}
                    </dd>
                  </div>
                </dl>

                {canCancelJob(selectedJob.status) && (
                  <div className="flex justify-end border-t border-[#222736] pt-4">
                    <Button
                      type="button"
                      variant="danger"
                      size="md"
                      disabled={Boolean(cancellingJobId)}
                      onClick={() => void cancelAnyJob(selectedJob.id)}
                    >
                      <Ban className="h-4 w-4" />
                      <span>Huỷ khẩn cấp Job này</span>
                    </Button>
                  </div>
                )}
              </div>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
