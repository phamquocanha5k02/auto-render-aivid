"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Clapperboard,
  Coins,
  Film,
  ListVideo,
  Sparkles,
  Users,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: typeof Sparkles;
}

const STUDIO_ITEMS: readonly NavItem[] = [
  { href: "/create", label: "Tạo video", icon: Sparkles },
  { href: "/gallery", label: "Thư viện của tôi", icon: Film },
  { href: "/credits", label: "Số dư & giao dịch", icon: Coins },
];

const ADMIN_ITEMS: readonly NavItem[] = [
  { href: "/admin/users", label: "Quản lý người dùng", icon: Users },
  { href: "/admin/jobs", label: "Giám sát mọi job", icon: ListVideo },
];

interface SidebarNavProps {
  onNavigate?: () => void;
}

export function SidebarNav({ onNavigate }: SidebarNavProps) {
  const pathname = usePathname();
  const { user } = useAuth();

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex h-full flex-col justify-between bg-[#0c0e15] px-3 py-4">
      <div className="space-y-6">
        <Link
          href="/create"
          onClick={onNavigate}
          className="flex items-center gap-2.5 px-2.5 py-1.5"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#fbbf24]">
            <Clapperboard className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#f3f4f6]">
              AI Video Studio
            </p>
            <p className="font-mono text-[11px] text-[#64748b]">Bàn dựng v1</p>
          </div>
        </Link>

        <nav aria-label="Điều hướng chính" className="space-y-1">
          <p className="px-2.5 pb-1 text-xs font-medium text-[#64748b]">
            Không gian sáng tạo
          </p>
          {STUDIO_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "studio-pressable flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium",
                  active
                    ? "border border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fbbf24]"
                    : "studio-hover-surface border border-transparent text-[#94a3b8] hover:text-[#f3f4f6]",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {user?.role === "admin" && (
          <nav aria-label="Điều hướng quản trị" className="space-y-1">
            <p className="px-2.5 pb-1 text-xs font-medium text-[#64748b]">
              Quản trị hệ thống
            </p>
            {ADMIN_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "studio-pressable flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium",
                    active
                      ? "border border-[#22d3ee]/35 bg-[#22d3ee]/12 text-[#67e8f9]"
                      : "studio-hover-surface border border-transparent text-[#94a3b8] hover:text-[#f3f4f6]",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        )}
      </div>

      <div className="rounded-xl border border-[#222736] bg-[#11131a] p-3">
        <p className="truncate text-xs font-medium text-[#e2e8f0]">
          {user?.email ?? "—"}
        </p>
        <p className="mt-0.5 font-mono text-[11px] text-[#64748b]">
          Vai trò: {user?.role === "admin" ? "Quản trị viên" : "Nhà sáng tạo"}
        </p>
      </div>
    </div>
  );
}
