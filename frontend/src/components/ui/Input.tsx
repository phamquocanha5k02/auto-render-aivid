import * as React from "react";
import { cn } from "@/lib/utils";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          "flex h-11 w-full rounded-lg border border-[#222736] bg-[#0c0e15] px-3.5 py-2 text-base text-[#f3f4f6] placeholder:text-[#64748b] transition-colors duration-150 focus-visible:border-[#f59e0b] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f59e0b] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm",
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";
