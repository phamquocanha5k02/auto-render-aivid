import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Loader2,
} from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/Badge";
import { JOB_STATUS_LABELS, type JobStatus } from "@/lib/job-state";
import { cn } from "@/lib/utils";

export interface JobStatusBadgeProps {
  status: JobStatus;
  className?: string;
}

const VARIANT_BY_STATUS: Record<JobStatus, NonNullable<BadgeProps["variant"]>> = {
  queued: "amber",
  processing: "cyan",
  completed: "success",
  failed: "danger",
  cancelled: "neutral",
};

export function JobStatusBadge({ status, className }: JobStatusBadgeProps) {
  return (
    <Badge
      variant={VARIANT_BY_STATUS[status]}
      className={cn("shrink-0 whitespace-nowrap", className)}
    >
      {status === "queued" && <Clock className="h-3 w-3 shrink-0" />}
      {status === "processing" && (
        <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
      )}
      {status === "completed" && <CheckCircle2 className="h-3 w-3 shrink-0" />}
      {status === "failed" && <AlertTriangle className="h-3 w-3 shrink-0" />}
      {status === "cancelled" && <Ban className="h-3 w-3 shrink-0" />}
      <span>{JOB_STATUS_LABELS[status]}</span>
    </Badge>
  );
}
