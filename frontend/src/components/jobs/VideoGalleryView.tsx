"use client";

import Link from "next/link";
import { AlertCircle, Film, Loader2, Plus, RefreshCw } from "lucide-react";
import { GalleryCard } from "@/components/jobs/GalleryCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  type GalleryStatusFilter,
  useJobsGallery,
} from "@/hooks/useJobsGallery";
import { JOB_STATUS_LABELS } from "@/lib/job-state";
import { cn } from "@/lib/utils";

const FILTER_OPTIONS: readonly { value: GalleryStatusFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "processing", label: JOB_STATUS_LABELS.processing },
  { value: "queued", label: JOB_STATUS_LABELS.queued },
  { value: "completed", label: JOB_STATUS_LABELS.completed },
  { value: "failed", label: JOB_STATUS_LABELS.failed },
  { value: "cancelled", label: JOB_STATUS_LABELS.cancelled },
];

export function VideoGalleryView() {
  const {
    statusFilter,
    items,
    nextCursor,
    isLoading,
    isLoadingMore,
    error,
    setStatusFilter,
    reload,
    loadMore,
  } = useJobsGallery();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Lọc theo trạng thái job"
          className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-[#222736] bg-[#0c0e15] p-1.5 [touch-action:pan-x]"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={cn(
                  "studio-pressable shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b]",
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

        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isLoading}
            onClick={() => void reload()}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            />
            <span>Làm mới</span>
          </Button>

          <Button asChild variant="primary" size="sm">
            <Link href="/create">
              <Plus className="h-3.5 w-3.5" />
              <span>Tạo video mới</span>
            </Link>
          </Button>
        </div>
      </div>

      {error && items.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f43f5e]/40 bg-[#f43f5e]/10 px-4 py-3 text-xs text-[#fecdd3]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#fda4af]" />
            <span className="[overflow-wrap:anywhere]">{error}</span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void reload()}
          >
            Thử lại
          </Button>
        </div>
      )}

      {isLoading && items.length === 0 ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Card key={idx} className="overflow-hidden">
              <Skeleton className="aspect-video w-full rounded-none" />
              <div className="space-y-3 p-4">
                <div className="flex justify-between gap-2">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-5 w-24" />
                </div>
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </Card>
          ))}
        </div>
      ) : error && items.length === 0 ? (
        <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <AlertCircle className="h-8 w-8 text-[#fda4af]" />
          <h2 className="mt-3 text-base font-semibold text-[#f3f4f6]">
            Không tải được thư viện video
          </h2>
          <p className="mt-1 max-w-md text-sm text-[#94a3b8] [overflow-wrap:anywhere]">
            {error}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="md"
            className="mt-5"
            onClick={() => void reload()}
          >
            <RefreshCw className="h-4 w-4" />
            <span>Thử tải lại</span>
          </Button>
        </Card>
      ) : items.length === 0 ? (
        <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#222736] bg-[#171a24] text-[#94a3b8]">
            <Film className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#f3f4f6]">
            {statusFilter === "all"
              ? "Thư viện cá nhân chưa có bản dựng nào"
              : "Không có video nào khớp bộ lọc trạng thái này"}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-[#94a3b8]">
            {statusFilter === "all"
              ? "Bắt đầu từ kịch bản văn bản hoặc một khung hình gốc để tạo video AI đầu tiên của bạn."
              : "Bạn có thể chuyển về xem toàn bộ danh sách hoặc tạo thêm cảnh quay mới."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {statusFilter !== "all" && (
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setStatusFilter("all")}
              >
                Xem tất cả trạng thái
              </Button>
            )}
            <Button asChild variant="primary" size="md">
              <Link href="/create">
                <Plus className="h-4 w-4" />
                <span>Mở bàn dựng video</span>
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((job) => (
              <GalleryCard key={job.id} job={job} />
            ))}
          </div>

          {nextCursor && (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                disabled={isLoadingMore}
                onClick={() => void loadMore()}
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Đang tải trang tiếp theo…</span>
                  </>
                ) : (
                  <span>Tải thêm bản dựng cũ hơn</span>
                )}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
