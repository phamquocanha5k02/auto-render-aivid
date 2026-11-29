import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";

export default function CreatePage() {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#f3f4f6]">
            Bàn dựng Video AI
          </h1>
          <p className="mt-1 text-sm text-[#94a3b8]">
            Tạo video từ kịch bản văn bản hoặc ảnh đầu vào qua kho lưu trữ riêng tư.
          </p>
        </div>
        <Badge variant="amber">Giai đoạn 1 · Khung Studio sẵn sàng</Badge>
      </header>

      <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#fbbf24]">
          <Sparkles className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-[#f3f4f6]">
          Không gian tạo video sẽ mở ở Giai đoạn 2
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-[#94a3b8]">
          Khung xác thực JWT, quản lý số dư credit, tầng API client và MSW giả lập đã sẵn sàng. Tab Text-to-Video và Image-to-Video sẽ được hoàn thiện ở giai đoạn tiếp theo.
        </p>
      </Card>
    </div>
  );
}
