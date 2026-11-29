"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Eraser,
  Loader2,
  Send,
  WandSparkles,
} from "lucide-react";
import { CreditSummaryPanel } from "@/components/create/CreditSummaryPanel";
import { ImageUploadDropzone } from "@/components/create/ImageUploadDropzone";
import { ModeTabs } from "@/components/create/ModeTabs";
import { RecentSubmittedJobCard } from "@/components/create/RecentSubmittedJobCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Label } from "@/components/ui/Label";
import { Textarea } from "@/components/ui/Textarea";
import { useCreateVideoJob } from "@/hooks/useCreateVideoJob";
import { useCreditBalance } from "@/hooks/useCreditBalance";
import { useImageUpload } from "@/hooks/useImageUpload";
import type { JobMode } from "@/lib/create-job-flow";
import { cn, formatCredits } from "@/lib/utils";
import { MAX_PROMPT_LENGTH } from "@/lib/validation";

const IS_MOCK_MODE = process.env.NEXT_PUBLIC_USE_MOCK === "true";

const PROMPT_STARTERS: readonly {
  label: string;
  mode: JobMode | "both";
  text: string;
}[] = [
  {
    label: "Sương sớm phố cổ",
    mode: "both",
    text: "Máy quay dolly chậm dọc con phố cổ Hà Nội lúc 5 giờ sáng, làn sương mỏng phản chiếu ánh đèn vàng ấm trên mặt đường ướt mưa, chuyển động tự nhiên, ánh sáng điện ảnh.",
  },
  {
    label: "Cận cảnh giọt cà phê",
    mode: "text_to_video",
    text: "Góc máy macro 85mm quay chậm giọt cà phê phin rơi xuống mặt ly thuỷ tinh trong quán tối, làn khói mỏng bốc lên dưới luồng sáng xiên ấm áp, độ sâu trường ảnh nông.",
  },
  {
    label: "Chuyển động máy quay từ ảnh",
    mode: "image_to_video",
    text: "Giữ nguyên bố cục và nhân vật trong ảnh gốc, máy quay đẩy nhẹ về phía trước kết hợp gió thổi khẽ qua mái tóc và ánh nắng chiều dịch chuyển mềm mại.",
  },
];

export function VideoCreationStudio() {
  const promptFieldId = useId();
  const [mode, setMode] = useState<JobMode>("text_to_video");
  const [prompt, setPrompt] = useState("");

  const {
    balance,
    isLoading: isLoadingBalance,
    error: balanceError,
    refresh: refreshBalance,
  } = useCreditBalance();

  const imageUpload = useImageUpload();
  const {
    isSubmitting,
    submitError,
    cooldownSeconds,
    recentJobs,
    submitJob,
    clearSubmitError,
  } = useCreateVideoJob();

  const promptLength = prompt.length;
  const trimmedPromptLength = prompt.trim().length;
  const isOverPromptLimit = promptLength > MAX_PROMPT_LENGTH;
  const isNearPromptLimit = !isOverPromptLimit && promptLength >= MAX_PROMPT_LENGTH - 120;

  const isUploadBlocking =
    mode === "image_to_video" &&
    (imageUpload.phase !== "uploaded" || !imageUpload.objectKey);

  const canSubmit =
    !isSubmitting &&
    cooldownSeconds === 0 &&
    trimmedPromptLength >= 1 &&
    !isOverPromptLimit &&
    !isUploadBlocking;

  const visibleStarters = PROMPT_STARTERS.filter(
    (starter) => starter.mode === "both" || starter.mode === mode,
  );

  const handleModeChange = (nextMode: JobMode) => {
    setMode(nextMode);
    if (submitError) {
      clearSubmitError();
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await submitJob({
      mode,
      prompt,
      inputImageKey: mode === "image_to_video" ? imageUpload.objectKey : null,
    });
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      <form
        onSubmit={(event) => void handleSubmit(event)}
        noValidate
        className="space-y-5 lg:col-span-8"
      >
        <Card className="space-y-6 p-5 sm:p-6">
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-[#f3f4f6]">
              Chế độ dựng cảnh
            </h2>
            <ModeTabs
              value={mode}
              onValueChange={handleModeChange}
              disabled={isSubmitting}
            />
          </div>

          {mode === "image_to_video" && (
            <ImageUploadDropzone
              phase={imageUpload.phase}
              selected={imageUpload.selected}
              errorMessage={imageUpload.errorMessage}
              disabled={isSubmitting}
              onSelectFile={(file) => void imageUpload.selectAndUploadFile(file)}
              onRetryUpload={() => void imageUpload.retryUpload()}
              onClearImage={imageUpload.clearImage}
            />
          )}

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor={promptFieldId}>
                {mode === "image_to_video"
                  ? "Kịch bản chuyển động & góc máy"
                  : "Kịch bản cảnh quay"}
              </Label>

              <span
                aria-live="polite"
                className={cn(
                  "font-mono text-xs tabular-nums",
                  isOverPromptLimit
                    ? "font-semibold text-[#fda4af]"
                    : isNearPromptLimit
                      ? "text-[#fbbf24]"
                      : "text-[#94a3b8]",
                )}
              >
                {formatCredits(promptLength)} / {formatCredits(MAX_PROMPT_LENGTH)}
              </span>
            </div>

            <Textarea
              id={promptFieldId}
              rows={6}
              value={prompt}
              disabled={isSubmitting}
              onChange={(event) => {
                setPrompt(event.target.value);
                if (submitError) {
                  clearSubmitError();
                }
              }}
              placeholder={
                mode === "image_to_video"
                  ? "Mô tả hướng di chuyển máy quay, chuyển động của chủ thể và sự thay đổi ánh sáng từ khung hình gốc…"
                  : "Mô tả bối cảnh, chủ thể, ống kính, chuyển động máy quay và bầu không khí ánh sáng bạn muốn dựng…"
              }
              aria-invalid={isOverPromptLimit}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs text-[#94a3b8]">
                  <WandSparkles className="h-3.5 w-3.5 text-[#fbbf24]" />
                  Gợi ý nhanh:
                </span>
                {visibleStarters.map((starter) => (
                  <button
                    key={starter.label}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setPrompt(starter.text);
                      if (submitError) clearSubmitError();
                    }}
                    className="studio-pressable studio-hover-surface rounded-md border border-[#222736] bg-[#0c0e15] px-2.5 py-1 text-xs text-[#cbd5e1] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f59e0b] disabled:opacity-50"
                  >
                    {starter.label}
                  </button>
                ))}
              </div>

              {prompt.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => {
                    setPrompt("");
                    if (submitError) clearSubmitError();
                  }}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Xoá kịch bản</span>
                </Button>
              )}
            </div>

            {IS_MOCK_MODE && (
              <p className="text-[11px] leading-relaxed text-[#64748b]">
                Mẹo kiểm thử MSW: thêm <code className="text-[#94a3b8]">[reject]</code> vào kịch bản để thử lỗi từ chối chính sách (<code className="text-[#94a3b8]">422</code>), hoặc <code className="text-[#94a3b8]">[fail]</code> để giả lập worker thất bại và hoàn credit.
              </p>
            )}
          </div>

          {balance !== null && balance <= 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f59e0b]/35 bg-[#f59e0b]/10 px-4 py-3 text-xs text-[#fde68a]">
              <div className="flex min-w-0 items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
                <span className="leading-relaxed">
                  Số dư hiển thị hiện tại là <strong>0 credit</strong>. Nếu bạn vừa được cấp thêm credit, hãy bấm làm mới số dư trước khi gửi job.
                </span>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void refreshBalance()}
              >
                Làm mới số dư
              </Button>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="rounded-xl border border-[#f43f5e]/40 bg-[#f43f5e]/10 p-4 text-xs text-[#fecdd3]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-[#fda4af]">
                    {submitError.title}
                  </p>
                  <p className="break-words leading-relaxed text-[#fecdd3]">
                    {submitError.detail}
                  </p>
                </div>
                {cooldownSeconds > 0 && (
                  <Badge variant="danger" className="shrink-0 font-mono tabular-nums">
                    {cooldownSeconds}s
                  </Badge>
                )}
              </div>

              {submitError.kind === "credits" && (
                <div className="mt-3">
                  <Link
                    href="/credits"
                    className="inline-flex items-center font-medium text-[#fbbf24] underline underline-offset-4"
                  >
                    Mở trang quản lý Credits
                  </Link>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-[#222736] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 text-xs leading-relaxed text-[#94a3b8]">
              {mode === "image_to_video" && isUploadBlocking ? (
                <span>
                  Cần tải xong một ảnh đầu vào hợp lệ để mở nút xếp hàng dựng video.
                </span>
              ) : isOverPromptLimit ? (
                <span className="text-[#fda4af]">
                  Kịch bản đang vượt quá {formatCredits(MAX_PROMPT_LENGTH)} ký tự cho phép.
                </span>
              ) : (
                <span>
                  Job mới sẽ khởi tạo ở trạng thái <code className="text-[#cbd5e1]">queued</code> và xử lý bất đồng bộ.
                </span>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={!canSubmit}
              className="w-full shrink-0 sm:w-auto"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Đang xếp hàng…</span>
                </>
              ) : cooldownSeconds > 0 ? (
                <span className="font-mono tabular-nums">
                  Chờ {cooldownSeconds}s để gửi lại
                </span>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Đưa vào hàng đợi dựng</span>
                </>
              )}
            </Button>
          </div>
        </Card>
      </form>

      <aside className="space-y-4 lg:col-span-4">
        <CreditSummaryPanel
          mode={mode}
          balance={balance}
          isLoadingBalance={isLoadingBalance}
          balanceError={balanceError}
          onRefreshBalance={() => void refreshBalance()}
        />
        <RecentSubmittedJobCard jobs={recentJobs} />
      </aside>
    </div>
  );
}
