import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[#222736] bg-[#11131a] text-[#f3f4f6]",
        className,
      )}
      {...props}
    />
  );
}
