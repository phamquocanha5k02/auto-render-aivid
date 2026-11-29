"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/hooks/useAuth";

interface AuthGuardProps {
  children: ReactNode;
  requireAdmin?: boolean;
}

export function AuthGuard({ children, requireAdmin = false }: AuthGuardProps) {
  const { user, status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-[#090a0f] p-6">
        <div className="w-full max-w-md space-y-3 rounded-xl border border-[#222736] bg-[#11131a] p-6">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>
    );
  }

  if (requireAdmin && user?.role !== "admin") {
    return (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center p-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#f43f5e]/35 bg-[#f43f5e]/10 text-[#fda4af]">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-[#f3f4f6]">
          Khu vực chỉ dành cho quản trị viên
        </h2>
        <p className="mt-1.5 max-w-sm text-sm text-[#94a3b8]">
          Tài khoản hiện tại không có quyền truy cập mục quản trị người dùng và hệ thống.
        </p>
        <Button asChild variant="secondary" className="mt-5">
          <Link href="/create">Quay về bàn dựng video</Link>
        </Button>
      </div>
    );
  }

  return <>{children}</>;
}
