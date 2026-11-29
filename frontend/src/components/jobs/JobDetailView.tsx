"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  FileSearch,
  GitBranch,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { JobProgressBar } from "@/components/jobs/JobProgressBar";
import { JobStatusBadge } from "@/components/jobs/JobStatusBadge";
import { VideoPlayerCard } from "@/components/jobs/VideoPlayerCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useJobDetail } from "@/hooks/useJobDetail";
import {
  canCancelJob,
  canRetryJob,
  JOB_MODE_LABELS,
} from "@/lib/job-state";
import { formatDateTime } from "@/lib/utils";

export interface JobDetailViewProps {
  jobId: string;
}

export function JobDetailView({ jobId }: JobDetailViewProps) {
  const router = useRouter();
  const {
    job,
    isLoading,
    notFound,
    error,
    connectionState,
    isCancelling,
    isRetrying,
    isRefreshingUrl,
    actionError,
    reload,
    refreshOutputUrl,
    performCancel,
    performRetry,
  } = useJobDetail(jobId);

  const onRetryClick = async () => {
    const newJob = await performRetry();
    if (newJob) {
      router.push(`/jobs/${newJob.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="secondary" size="sm">
          <Link href="/gallery">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Quay lại thư viện</span>
          </Link>
        </Button>

        <Button asChild variant="primary" size="sm">
          <Link href="/create">
            <Plus className="h-3.5 w-3.5" />
            <span>Tạo cảnh mới</span>
          </Link>
        </Button>
      </div>

      {isLoading && !job ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <Card className="overflow-hidden">
              <Skeleton className="aspect-video w-full rounded-none" />
              <div className="p-4">
                <Skeleton className="h-5 w-48" />
              </div>
            </Card>
            <Card className="space-y-3 p-5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </Card>
          </div>
          <div className="space-y-4 lg:col-span-4">
            <Card className="space-y-4 p-5">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-24 w-full" />
            </Card>
          </div>
        </div>
      ) : notFound ? (
        <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <FileSearch className="h-8 w-8 text-[#94a3b8]" />
          <h1 className="mt-3 text-base font-semibold text-[#f3f4f6]">
            Không tìm thấy bản dựng này
          </h1>
          <p className="mt-1.5 max-w-md text-sm text-[#94a3b8]">
            Job không tồn tại hoặc không thuộc tài khoản đang đăng nhập của bạn.
          </p>
          <Button asChild variant="secondary" size="md" className="mt-5">
            <Link href="/gallery">Về thư viện của tôi</Link>
          </Button>
        </Card>
      ) : error || !job ? (
        <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <AlertCircle className="h-8 w-8 text-[#fda4af]" />
          <h1 className="mt-3 text-base font-semibold text-[#f3f4f6]">
            Không tải được chi tiết job
          </h1>
          <p className="mt-1.5 max-w-md text-sm text-[#94a3b8] [overflow-wrap:anywhere]">
            {error ?? "Đã xảy ra lỗi khi đọc dữ liệu từ máy chủ."}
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
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="space-y-5 lg:col-span-8">
            <VideoPlayerCard
              job={job}
              connectionState={connectionState}
              isRefreshingUrl={isRefreshingUrl}
              onRefreshUrl={() => void refreshOutputUrl()}
            />

            <Card className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#f3f4f6]">
                  Kịch bản cảnh quay
                </h2>
                <span className="text-xs text-[#94a3b8]">
                  {JOB_MODE_LABELS[job.mode]}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#e2e8f0] [overflow-wrap:anywhere]">
                {job.prompt}
              </p>
            </Card>
          </div>

          <aside className="space-y-4 lg:col-span-4">
            <Card className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-sm font-semibold text-[#f3f4f6]">
                  Trạng thái & Thao tác
                </h1>
                <JobStatusBadge status={job.status} />
              </div>

              <JobProgressBar progress={job.progress} status={job.status} />

              {actionError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#f43f5e]/40 bg-[#f43f5e]/10 p-3 text-xs leading-relaxed text-[#fecdd3] [overflow-wrap:anywhere]"
                >
                  {actionError}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                {canCancelJob(job.status) && (
                  <Button
                    type="button"
                    variant="danger"
                    size="md"
                    disabled={isCancelling}
                    onClick={() => void performCancel()}
                    className="w-full"
                  >
                    {isCancelling ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Đang gửi lệnh huỷ…</span>
                      </>
                    ) : (
                      <>
                        <Ban className="h-4 w-4" />
                        <span>Huỷ job & hoàn credit</span>
                      </>
                    )}
                  </Button>
                )}

                {canRetryJob(job.status) && (
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    disabled={isRetrying}
                    onClick={() => void onRetryClick()}
                    className="w-full"
                  >
                    {isRetrying ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Đang khởi tạo bản dựng mới…</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-4 w-4" />
                        <span>Tạo lại bản dựng mới</span>
                      </>
                    )}
                  </Button>
                )}

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void reload()}
                  className="w-full"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Đồng bộ lại từ máy chủ</span>
                </Button>
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="text-sm font-semibold text-[#f3f4f6]">
                Thông tin định danh & Mốc thời gian
              </h2>

              <dl className="mt-3.5 space-y-2.5 text-xs">
                <div className="space-y-1 border-b border-[#222736] pb-2">
                  <dt className="text-[#94a3b8]">Mã Job</dt>
                  <dd className="font-mono text-[#e2e8f0] [overflow-wrap:anywhere]">
                    {job.id}
                  </dd>
                </div>

                {job.source_job_id && (
                  <div className="space-y-1 border-b border-[#222736] pb-2">
                    <dt className="flex items-center gap-1.5 text-[#94a3b8]">
                      <GitBranch className="h-3.5 w-3.5 shrink-0 text-[#fbbf24]" />
                      <span>Tạo lại từ Job gốc</span>
                    </dt>
                    <dd>
                      <Link
                        href={`/jobs/${job.source_job_id}`}
                        className="font-mono text-[#fbbf24] underline underline-offset-4 [overflow-wrap:anywhere]"
                      >
                        {job.source_job_id}
                      </Link>
                    </dd>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 border-b border-[#222736] pb-2">
                  <dt className="text-[#94a3b8]">Engine kết xuất</dt>
                  <dd className="font-mono text-[#e2e8f0]">{job.provider}</dd>
                </div>

                <div className="flex items-center justify-between gap-3 border-b border-[#222736] pb-2">
                  <dt className="text-[#94a3b8]">Phiên bản trạng thái</dt>
                  <dd className="font-mono tabular-nums text-[#e2e8f0]">
                    v{job.version}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3 border-b border-[#222736] pb-2">
                  <dt className="text-[#94a3b8]">Tạo lúc</dt>
                  <dd className="font-mono tabular-nums text-[#cbd5e1]">
                    {formatDateTime(job.created_at)}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3 border-b border-[#222736] pb-2">
                  <dt className="text-[#94a3b8]">Bắt đầu xử lý</dt>
                  <dd className="font-mono tabular-nums text-[#cbd5e1]">
                    {formatDateTime(job.started_at)}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <dt className="text-[#94a3b8]">Hoàn tất lúc</dt>
                  <dd className="font-mono tabular-nums text-[#cbd5e1]">
                    {formatDateTime(job.finished_at)}
                  </dd>
                </div>
              </dl>
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
