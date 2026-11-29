import type { ReactNode } from "react";
import { Clapperboard } from "lucide-react";

interface AuthSplitLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthSplitLayout({ title, subtitle, children }: AuthSplitLayoutProps) {
  return (
    <div className="grid min-h-[100svh] grid-cols-1 bg-[#090a0f] lg:grid-cols-12">
      {/* Left cinema aperture frame (desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-[#222736] bg-[#0c0e15] p-10 lg:col-span-7 lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "radial-gradient(circle at 22% 18%, rgba(245, 158, 11, 0.14), transparent 46%), radial-gradient(circle at 80% 78%, rgba(34, 211, 238, 0.08), transparent 42%)",
          }}
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#fbbf24]">
            <Clapperboard className="h-5 w-5" />
          </div>
          <div>
            <p className="text-base font-semibold tracking-tight text-[#f3f4f6]">
              AI Video Studio
            </p>
            <p className="font-mono text-xs text-[#64748b]">24fps · Render Pipeline v1</p>
          </div>
        </div>

        {/* Camera viewfinder frame */}
        <div className="relative z-10 my-auto max-w-xl">
          <div className="rounded-2xl border border-[#222736] bg-[#090a0f]/90 p-6">
            <div className="mb-4 flex items-center justify-between font-mono text-xs text-[#64748b]">
              <span className="inline-flex items-center gap-2 text-[#fbbf24]">
                <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
                REC · 00:00:04:18
              </span>
              <span>16:9 · H.264 Private Bucket</span>
            </div>
            <blockquote className="text-2xl font-medium leading-snug tracking-tight text-[#f3f4f6]">
              Biến kịch bản phân cảnh và ảnh tĩnh thành thước phim chuyển động trực tiếp trên bàn dựng tối.
            </blockquote>
            <p className="mt-3 text-sm leading-relaxed text-[#94a3b8]">
              Theo dõi tiến độ dựng hình theo thời gian thực qua luồng sự kiện trực tiếp, tự động bảo toàn credit khi huỷ hoặc gặp sự cố.
            </p>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-[#64748b]">
          <span>Phòng dựng video thế hệ mới</span>
          <span className="font-mono">JWT Bearer · SSE v1</span>
        </div>
      </aside>

      {/* Right credential console */}
      <main className="flex flex-col justify-center px-6 py-10 sm:px-12 lg:col-span-5 lg:px-14">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#f59e0b]/40 bg-[#f59e0b]/15 text-[#fbbf24]">
              <Clapperboard className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold text-[#f3f4f6]">AI Video Studio</span>
          </div>

          <header className="mb-7">
            <h1 className="text-2xl font-semibold tracking-tight text-[#f3f4f6]">{title}</h1>
            <p className="mt-1.5 text-sm text-[#94a3b8]">{subtitle}</p>
          </header>

          {children}
        </div>
      </main>
    </div>
  );
}
