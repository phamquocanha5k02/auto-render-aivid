import { Coins } from "lucide-react";
import { Card } from "@/components/ui/Card";

export default function CreditsPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-[#f3f4f6]">
          Số dư & lịch sử giao dịch
        </h1>
        <p className="mt-1 text-sm text-[#94a3b8]">
          Theo dõi biến động credit khi khởi tạo, hoàn trả hoặc được quản trị viên điều chỉnh.
        </p>
      </header>

      <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fbbf24]">
          <Coins className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-[#f3f4f6]">
          Bảng sổ cái chi tiết sẽ triển khai ở Giai đoạn 4
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-[#94a3b8]">
          Số dư hiện tại đã được hiển thị trực tiếp trên thanh công cụ phía trên.
        </p>
      </Card>
    </div>
  );
}
