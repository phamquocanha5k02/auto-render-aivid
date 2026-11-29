"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { Clapperboard, ImagePlus } from "lucide-react";
import type { JobMode } from "@/lib/create-job-flow";
import { cn } from "@/lib/utils";

export interface ModeTabsProps {
  value: JobMode;
  onValueChange: (mode: JobMode) => void;
  disabled?: boolean;
}

const MODE_ITEMS: readonly {
  value: JobMode;
  label: string;
  subtitle: string;
  icon: typeof Clapperboard;
}[] = [
  {
    value: "text_to_video",
    label: "Từ kịch bản văn bản",
    subtitle: "Dựng cảnh trực tiếp từ lời mô tả",
    icon: Clapperboard,
  },
  {
    value: "image_to_video",
    label: "Từ khung hình gốc",
    subtitle: "Tạo chuyển động từ ảnh JPEG, PNG, WebP",
    icon: ImagePlus,
  },
];

export function ModeTabs({ value, onValueChange, disabled = false }: ModeTabsProps) {
  return (
    <Tabs.Root
      value={value}
      onValueChange={(next) => {
        if (next === "text_to_video" || next === "image_to_video") {
          onValueChange(next);
        }
      }}
    >
      <Tabs.List
        aria-label="Chọn chế độ tạo video"
        className="grid grid-cols-1 gap-2 rounded-xl border border-[#222736] bg-[#0c0e15] p-1.5 sm:grid-cols-2"
      >
        {MODE_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = value === item.value;
          return (
            <Tabs.Trigger
              key={item.value}
              value={item.value}
              disabled={disabled}
              className={cn(
                "studio-pressable flex min-w-0 items-start gap-3 rounded-lg border px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b] disabled:pointer-events-none disabled:opacity-50",
                isActive
                  ? "border-[#f59e0b]/45 bg-[#171a24] text-[#f3f4f6] shadow-xs"
                  : "studio-hover-surface border-transparent bg-transparent text-[#94a3b8]",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                  isActive
                    ? "border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#fbbf24]"
                    : "border-[#222736] bg-[#11131a] text-[#64748b]",
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold leading-snug">
                  {item.label}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-[#94a3b8]">
                  {item.subtitle}
                </span>
              </span>
            </Tabs.Trigger>
          );
        })}
      </Tabs.List>
    </Tabs.Root>
  );
}
