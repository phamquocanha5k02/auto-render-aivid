"use client";

import { useEffect, useState, type ReactNode } from "react";

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

let workerStartPromise: Promise<void> | null = null;

async function ensureMswStarted(): Promise<void> {
  if (!USE_MOCK || typeof window === "undefined") {
    return;
  }
  if (!workerStartPromise) {
    workerStartPromise = import("@/mocks/browser").then(async ({ mswWorker }) => {
      await mswWorker.start({
        onUnhandledRequest: "bypass",
        quiet: true,
      });
    });
  }
  await workerStartPromise;
}

export function MswProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!USE_MOCK);

  useEffect(() => {
    if (!USE_MOCK) return;
    let active = true;
    void ensureMswStarted().finally(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-[100svh] items-center justify-center bg-[#090a0f] text-sm text-[#94a3b8]">
        Đang khởi động môi trường giả lập Studio…
      </div>
    );
  }

  return <>{children}</>;
}
