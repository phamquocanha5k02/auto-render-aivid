import Link from "next/link";
import { AlertTriangle, Ban, Film, Play } from "lucide-react";
import type { Job } from "@/api/jobs";
import { JobProgressBar } from "@/components/jobs/JobProgressBar";
import { JobStatusBadge } from "@/components/jobs/JobStatusBadge";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { JOB_MODE_LABELS } from "@/lib/job-state";
import { formatDateTime } from "@/lib/utils";

export interface GalleryCardProps {
  job: Job;
}

export function GalleryCard({ job }: GalleryCardProps) {
  return (
    <Card className="flex min-w-0 flex-col overflow-hidden">
      <Link
        href={`/jobs/${job.id}`}
        className="studio-pressable group relative block aspect-video w-full overflow-hidden bg-[#090a0f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#f59e0b]"
      >
        {job.status === "completed" && job.output_url ? (
          <>
            <video
              src={job.output_url}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
            <div className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/65 px-2.5 py-1 text-xs font-medium text-[#f3f4f6] backdrop-blur-xs">
              <Play className="h-3 w-3 fill-current text-[#fbbf24]" />
              <span>Xem & tải video</span>
            </div>
          </>
        ) : job.status === "queued" || job.status === "processing" ? (
          <div className="flex h-full w-full flex-col justify-between p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#cbd5e1]">
                {job.status === "queued" ? "Đang chờ worker…" : "Đang dựng hình…"}
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#67e8f9]">
                {job.progress}%
              </span>
            </div>
            <JobProgressBar
              progress={job.progress}
              status={job.status}
              showLabel={false}
            />
          </div>
        ) : job.status === "failed" ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center">
            <AlertTriangle className="h-6 w-6 text-[#fda4af]" />
            <span className="text-xs text-[#fda4af]">
              {job.error_code ? `Mã dừng: ${job.error_code}` : "Bản dựng thất bại"}
            </span>
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center">
            <Ban className="h-6 w-6 text-[#64748b]" />
            <span className="text-xs text-[#94a3b8]">Bản dựng đã huỷ</span>
          </div>
        )}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-4">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              title={job.id}
              className="font-mono text-xs font-medium tabular-nums text-[#94a3b8]"
            >
              #{job.id.slice(0, 8)}
            </span>
            <JobStatusBadge status={job.status} />
          </div>

          <Link
            href={`/jobs/${job.id}`}
            title={job.prompt}
            className="line-clamp-2 block text-sm leading-relaxed text-[#f3f4f6] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:underline [overflow-wrap:anywhere]"
          >
            {job.prompt}
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#222736] pt-3 text-[11px] text-[#94a3b8]">
          <Badge variant="neutral" className="shrink-0">
            <Film className="h-3 w-3 shrink-0" />
            <span>{JOB_MODE_LABELS[job.mode]}</span>
          </Badge>
          <span className="font-mono tabular-nums text-[#64748b]">
            {formatDateTime(job.created_at)}
          </span>
        </div>
      </div>
    </Card>
  );
}
