import { AdminUsersView } from "@/components/admin/AdminUsersView";

export default function AdminUsersPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-[#f3f4f6]">
          Quản lý người dùng
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#94a3b8]">
          Tra cứu tài khoản, kiểm tra sổ cái từng người dùng và điều chỉnh credit có ghi nhận lý do kiểm toán.
        </p>
      </header>

      <AdminUsersView />
    </div>
  );
}
