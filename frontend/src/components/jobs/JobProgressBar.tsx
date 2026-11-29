import type { JobStatus } from "@/lib/job-state";
import { cn } from "@/lib/utils";

export interface JobProgressBarProps {
  progress: number;
  status: JobStatus;
  showLabel?: boolean;
  className?: string;
}

const FILL_CLASS_BY_STATUS: Record<JobStatus, string> = {
  queued: "bg-[#f59e0b]",
  processing: "bg-[#22d3ee]",
  completed: "bg-[#10b981]",
  failed: "bg-[#f43f5e]",
  cancelled: "bg-[#64748b]",
};

export function JobProgressBar({
  progress,
  status,
  showLabel = true,
  className,
}: JobProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(progress)));
  // Ensure queued jobs show a subtle initial indicator without animating layout width
  const visualRatio =
    status === "queued" && clamped === 0 ? 0.04 : clamped / 100;

  return (
    <div className={cn("space-y-1.5", className)}>
      {showLabel && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-[#94a3b8]">Tiến độ kết xuất</span>
          <span className="font-mono font-medium tabular-nums text-[#f3f4f6]">
            {clamped}%
          </span>
        </div>
      )}

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label="Tiến độ kết xuất video"
        className="h-2 w-full overflow-hidden rounded-full bg-[#171a24]"
      >
        <div
          className={cn(
            "h-full w-full origin-left rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none",
            FILL_CLASS_BY_STATUS[status],
          )}
          style={{ transform: `scaleX(${visualRatio})` }}
        />
      </div>
    </div>
  );
}
