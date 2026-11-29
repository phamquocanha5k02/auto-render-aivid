import { VideoCreationStudio } from "@/components/create/VideoCreationStudio";

export default function CreatePage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-[#f3f4f6]">
          Bàn dựng Video AI
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#94a3b8]">
          Biên tập kịch bản văn bản hoặc tải khung hình gốc lên kho lưu trữ riêng tư để đưa cảnh quay vào hàng đợi xử lý bất đồng bộ.
        </p>
      </header>

      <VideoCreationStudio />
    </div>
  );
}
