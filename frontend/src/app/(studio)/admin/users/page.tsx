import { Users } from "lucide-react";
import { Card } from "@/components/ui/Card";

export default function AdminUsersPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-[#f3f4f6]">
          Quản lý người dùng
        </h1>
        <p className="mt-1 text-sm text-[#94a3b8]">
          Tra cứu tài khoản, kiểm tra số dư và điều chỉnh credit có ghi nhận lý do.
        </p>
      </header>

      <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#22d3ee]/35 bg-[#22d3ee]/12 text-[#67e8f9]">
          <Users className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-[#f3f4f6]">
          Bảng quản trị người dùng sẽ triển khai ở Giai đoạn 4
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-[#94a3b8]">
          Cơ chế kiểm soát quyền quản trị viên đã được kích hoạt trên toàn bộ nhánh đường dẫn này.
        </p>
      </Card>
    </div>
  );
}
