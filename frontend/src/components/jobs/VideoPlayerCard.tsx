"use client";

import {
  AlertTriangle,
  Ban,
  Download,
  Loader2,
  Radio,
  RefreshCw,
} from "lucide-react";
import type { Job } from "@/api/jobs";
import { JobProgressBar } from "@/components/jobs/JobProgressBar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { RealtimeConnectionState } from "@/hooks/useJobProgressStream";
import { describeJobErrorCode } from "@/lib/gallery-and-detail";
import { formatDateTime } from "@/lib/utils";

export interface VideoPlayerCardProps {
  job: Job;
  connectionState: RealtimeConnectionState;
  isRefreshingUrl: boolean;
  onRefreshUrl: () => void;
}

const CONNECTION_TEXT: Record<RealtimeConnectionState, string> = {
  idle: "Đang khởi tạo",
  connecting: "Đang mở luồng SSE…",
  live: "Luồng SSE trực tiếp",
  reconnecting: "Đang kết nối lại SSE…",
  polling_fallback: "Đồng bộ định kỳ dự phòng",
  closed: "Đã chốt trạng thái",
};

export function VideoPlayerCard({
  job,
  connectionState,
  isRefreshingUrl,
  onRefreshUrl,
}: VideoPlayerCardProps) {
  return (
    <Card className="overflow-hidden">
      <div className="relative aspect-video w-full bg-[#090a0f]">
        {job.status === "completed" && job.output_url ? (
          <video
            key={job.output_url}
            src={job.output_url}
            controls
            playsInline
            preload="metadata"
            onError={onRefreshUrl}
            className="h-full w-full bg-black object-contain"
          />
        ) : job.status === "queued" || job.status === "processing" ? (
          <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#22d3ee]/35 bg-[#22d3ee]/10 text-[#67e8f9]">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <p className="mt-4 text-sm font-semibold text-[#f3f4f6]">
              {job.status === "queued"
                ? "Job đang nằm trong hàng đợi xử lý"
                : "Worker đang kết xuất các khung hình video"}
            </p>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-[#94a3b8]">
              Trạng thái cập nhật tự động theo thời gian thực ngay sau khi máy chủ ghi nhận tiến độ mới.
            </p>
            <div className="mt-5 w-full max-w-sm">
              <JobProgressBar progress={job.progress} status={job.status} />
            </div>
          </div>
        ) : job.status === "failed" ? (
          <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#f43f5e]/35 bg-[#f43f5e]/12 text-[#fda4af]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <p className="mt-4 text-sm font-semibold text-[#fda4af]">
              Không thể hoàn tất bản dựng này
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#cbd5e1] [overflow-wrap:anywhere]">
              {describeJobErrorCode(job.error_code)}
            </p>
            {job.error_code && (
              <Badge variant="danger" className="mt-3 font-mono">
                error_code: {job.error_code}
              </Badge>
            )}
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#222736] bg-[#171a24] text-[#94a3b8]">
              <Ban className="h-6 w-6" />
            </div>
            <p className="mt-4 text-sm font-semibold text-[#f3f4f6]">
              Job đã được huỷ theo yêu cầu
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#94a3b8]">
              Khoản credit tạm giữ cho lượt dựng này đã được hoàn lại nguyên vẹn. Bạn có thể bấm Tạo lại nếu muốn dựng cảnh mới từ cùng kịch bản.
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#222736] bg-[#11131a] px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2 text-xs text-[#94a3b8]">
          <Radio
            className={
              connectionState === "live"
                ? "h-3.5 w-3.5 shrink-0 text-[#10b981]"
                : connectionState === "reconnecting" ||
                    connectionState === "polling_fallback"
                  ? "h-3.5 w-3.5 shrink-0 text-[#fbbf24]"
                  : "h-3.5 w-3.5 shrink-0 text-[#64748b]"
            }
          />
          <span>{CONNECTION_TEXT[connectionState]}</span>
          {job.status === "completed" && job.output_url_expires_at && (
            <span className="hidden font-mono tabular-nums text-[#64748b] sm:inline">
              · URL hiệu lực tới {formatDateTime(job.output_url_expires_at)}
            </span>
          )}
        </div>

        {job.status === "completed" && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isRefreshingUrl}
              onClick={onRefreshUrl}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRefreshingUrl ? "animate-spin" : ""}`}
              />
              <span>Làm mới URL</span>
            </Button>

            {job.output_url && (
              <Button asChild variant="primary" size="sm">
                <a
                  href={job.output_url}
                  download={`studio-video-${job.id.slice(0, 8)}.mp4`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Tải video</span>
                </a>
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
