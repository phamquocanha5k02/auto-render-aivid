import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium",
  {
    variants: {
      variant: {
        neutral: "border-[#222736] bg-[#171a24] text-[#cbd5e1]",
        amber: "border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fbbf24]",
        cyan: "border-[#22d3ee]/35 bg-[#22d3ee]/12 text-[#67e8f9]",
        success: "border-[#10b981]/35 bg-[#10b981]/12 text-[#6ee7b7]",
        danger: "border-[#f43f5e]/35 bg-[#f43f5e]/12 text-[#fda4af]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
