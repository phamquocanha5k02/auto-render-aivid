import * as React from "react";
import { cn } from "@/lib/utils";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        className={cn(
          "flex min-h-[144px] w-full resize-y rounded-xl border border-[#222736] bg-[#0c0e15] px-4 py-3 text-base leading-relaxed text-[#f3f4f6] placeholder:text-[#64748b] transition-colors duration-150 focus-visible:border-[#f59e0b] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f59e0b] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm",
          className,
        )}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";
