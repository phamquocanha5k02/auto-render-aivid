import { VideoGalleryView } from "@/components/jobs/VideoGalleryView";

export default function GalleryPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-[#f3f4f6]">
          Thư viện của tôi
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#94a3b8]">
          Theo dõi tiến độ dựng hình trực tiếp, lọc theo trạng thái và phát hoặc tải xuống các bản video đã hoàn tất.
        </p>
      </header>

      <VideoGalleryView />
    </div>
  );
}
