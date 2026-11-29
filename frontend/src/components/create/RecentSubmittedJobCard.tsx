"use client";

import Link from "next/link";
import { Clock, Film, Layers } from "lucide-react";
import type { Job } from "@/api/jobs";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatDateTime } from "@/lib/utils";

export interface RecentSubmittedJobCardProps {
  jobs: Job[];
}

export function RecentSubmittedJobCard({ jobs }: RecentSubmittedJobCardProps) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 shrink-0 text-[#fbbf24]" />
          <h2 className="text-sm font-semibold text-[#f3f4f6]">
            Hàng đợi vừa gửi trong phiên
          </h2>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#94a3b8]">
          {jobs.length}
        </span>
      </div>

      {jobs.length === 0 ? (
        <div className="mt-3.5 rounded-xl border border-[#222736] bg-[#0c0e15] px-4 py-5 text-center">
          <Film className="mx-auto h-5 w-5 text-[#64748b]" />
          <p className="mt-2 text-xs leading-relaxed text-[#94a3b8]">
            Chưa có job nào được gửi trong phiên làm việc này. Sau khi xếp hàng, mã job và trạng thái khởi tạo sẽ xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <ul className="mt-3.5 space-y-2.5">
          {jobs.map((job) => (
            <li
              key={job.id}
              className="rounded-xl border border-[#222736] bg-[#0c0e15] p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  href={`/jobs/${job.id}`}
                  title={`Xem tiến độ job ${job.id}`}
                  className="font-mono text-xs font-medium tabular-nums text-[#fbbf24] underline-offset-4 hover:underline"
                >
                  #{job.id.slice(0, 8)}
                </Link>
                <div className="flex items-center gap-1.5">
                  <Badge variant="neutral" className="shrink-0">
                    {job.mode === "image_to_video" ? "Ảnh gốc" : "Văn bản"}
                  </Badge>
                  <Badge variant="amber" className="shrink-0">
                    <Clock className="h-3 w-3" />
                    <span>{job.status}</span>
                  </Badge>
                </div>
              </div>

              <p
                title={job.prompt}
                className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#f3f4f6] [overflow-wrap:anywhere]"
              >
                {job.prompt}
              </p>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] tabular-nums text-[#64748b]">
                  {formatDateTime(job.created_at)} · {job.provider}
                </p>
                <Link
                  href={`/jobs/${job.id}`}
                  className="text-xs font-medium text-[#67e8f9] underline-offset-4 hover:underline"
                >
                  Xem tiến độ trực tiếp
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4">
        <Button asChild variant="secondary" size="sm" className="w-full">
          <Link href="/gallery">Mở thư viện video</Link>
        </Button>
      </div>
    </Card>
  );
}
