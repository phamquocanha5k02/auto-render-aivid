"use client";

import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "@/components/providers/AuthProvider";
import { MswProvider } from "@/components/providers/MswProvider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <MswProvider>
      <AuthProvider>
        {children}
        <Toaster
          theme="dark"
          richColors
          closeButton
          position="bottom-right"
          mobileOffset={16}
        />
      </AuthProvider>
    </MswProvider>
  );
}
