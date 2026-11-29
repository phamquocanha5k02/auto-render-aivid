"use client";

import { useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { Coins, LogOut, Menu, RefreshCw, X } from "lucide-react";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/hooks/useAuth";
import { useCreditBalance } from "@/hooks/useCreditBalance";
import { formatCredits } from "@/lib/utils";

const IS_MOCK_MODE = process.env.NEXT_PUBLIC_USE_MOCK === "true";

export function TopBar() {
  const { logout } = useAuth();
  const { balance, isLoading, error, refresh } = useCreditBalance();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header
      className="flex h-14 shrink-0 items-center justify-between border-b border-[#222736] bg-[#0c0e15]/95 px-4 backdrop-blur-sm sm:px-6"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="flex items-center gap-3">
        <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
          <Dialog.Trigger asChild>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="lg:hidden"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="h-4 w-4" />
            </Button>
          </Dialog.Trigger>

          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-[#222736] bg-[#0c0e15] focus:outline-none"
            >
              <div className="flex items-center justify-between border-b border-[#222736] px-4 py-3">
                <Dialog.Title className="text-sm font-semibold text-[#f3f4f6]">
                  Điều hướng Studio
                </Dialog.Title>
                <Dialog.Close asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Đóng menu"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </Dialog.Close>
              </div>
              <div className="flex-1 overflow-y-auto overscroll-contain">
                <SidebarNav onNavigate={() => setMobileOpen(false)} />
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {IS_MOCK_MODE && (
          <Badge variant="cyan" title="Đang chạy bằng MSW giả lập hợp đồng API">
            MSW Mock
          </Badge>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        {/* Credit balance pill with loading & error state */}
        {isLoading && balance === null ? (
          <Skeleton className="h-9 w-28 rounded-lg" />
        ) : error ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void refresh()}
            title={error}
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#fda4af]" />
            <span>Thử tải lại credit</span>
          </Button>
        ) : (
          <Link
            href="/credits"
            className="studio-pressable studio-hover-surface inline-flex h-9 items-center gap-2 rounded-lg border border-[#222736] bg-[#11131a] px-3 text-xs font-medium text-[#f3f4f6]"
          >
            <Coins className="h-3.5 w-3.5 text-[#fbbf24]" />
            <span className="font-mono font-semibold text-[#fbbf24]">
              {balance !== null ? formatCredits(balance) : "—"}
            </span>
            <span className="hidden text-[#94a3b8] sm:inline">credits</span>
          </Link>
        )}

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={logout}
          aria-label="Đăng xuất"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Đăng xuất</span>
        </Button>
      </div>
    </header>
  );
}
