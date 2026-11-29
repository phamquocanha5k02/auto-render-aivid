import { AdminJobsView } from "@/components/admin/AdminJobsView";

export interface AdminJobsPageProps {
  searchParams: Promise<{
    user_id?: string | string[];
  }>;
}

export default async function AdminJobsPage({
  searchParams,
}: AdminJobsPageProps) {
  const resolved = await searchParams;
  const rawUserId = Array.isArray(resolved.user_id)
    ? (resolved.user_id[0] ?? "")
    : (resolved.user_id ?? "");

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-[#f3f4f6]">
          Giám sát mọi Job
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#94a3b8]">
          Theo dõi toàn bộ hàng đợi kết xuất của hệ thống, lọc theo người dùng và huỷ các job đang chạy khi cần thiết.
        </p>
      </header>

      <AdminJobsView initialUserId={rawUserId} />
    </div>
  );
}
