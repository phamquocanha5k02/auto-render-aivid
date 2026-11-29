import { CreditsOverviewView } from "@/components/credits/CreditsOverviewView";

export default function CreditsPage() {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-[#f3f4f6]">
          Số dư & lịch sử giao dịch
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#94a3b8]">
          Theo dõi biến động credit khi tạm giữ dựng video, hoàn trả tự động hoặc được quản trị viên điều chỉnh.
        </p>
      </header>

      <CreditsOverviewView />
    </div>
  );
}
