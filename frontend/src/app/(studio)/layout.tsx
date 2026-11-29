import type { ReactNode } from "react";
import { AuthGuard } from "@/components/layout/AuthGuard";
import { StudioShell } from "@/components/layout/StudioShell";

export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <StudioShell>{children}</StudioShell>
    </AuthGuard>
  );
}
