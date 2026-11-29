import { Film } from "lucide-react";
import { Card } from "@/components/ui/Card";

export default function GalleryPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-[#f3f4f6]">
          Thư viện của tôi
        </h1>
        <p className="mt-1 text-sm text-[#94a3b8]">
          Danh sách video cá nhân, lọc trạng thái và xem trước qua URL ký sẵn.
        </p>
      </header>

      <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#222736] bg-[#171a24] text-[#94a3b8]">
          <Film className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-[#f3f4f6]">
          Thư viện & tiến độ SSE sẽ triển khai ở Giai đoạn 3
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-[#94a3b8]">
          Tầng phân trang cursor và bộ đọc luồng sự kiện trực tiếp theo phiên bản đã sẵn sàng bên dưới.
        </p>
      </Card>
    </div>
  );
}
