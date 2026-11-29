"use client";

import { useId, useRef, useState } from "react";
import Image from "next/image";
import {
  AlertCircle,
  CheckCircle2,
  ImageUp,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Label } from "@/components/ui/Label";
import type { ImageUploadPhase, SelectedImageMeta } from "@/hooks/useImageUpload";
import { truncateMiddleFilename } from "@/lib/create-job-flow";
import { cn, formatFileSize } from "@/lib/utils";
import { ALLOWED_IMAGE_MIME_TYPES } from "@/lib/validation";

export interface ImageUploadDropzoneProps {
  phase: ImageUploadPhase;
  selected: SelectedImageMeta | null;
  errorMessage: string | null;
  disabled?: boolean;
  onSelectFile: (file: File) => void;
  onRetryUpload: () => void;
  onClearImage: () => void;
}

export function ImageUploadDropzone({
  phase,
  selected,
  errorMessage,
  disabled = false,
  onSelectFile,
  onRetryUpload,
  onClearImage,
}: ImageUploadDropzoneProps) {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const isUploading = phase === "presigning_uploading";
  const isBusy = disabled || isUploading;

  const openPicker = () => {
    if (isBusy) return;
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      onSelectFile(file);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    if (isBusy) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onSelectFile(file);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={inputId}>Khung hình đầu vào</Label>
        <span className="text-xs text-[#94a3b8]">
          JPEG, PNG hoặc WebP · tối đa 10 MiB
        </span>
      </div>

      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept={ALLOWED_IMAGE_MIME_TYPES.join(",")}
        disabled={isBusy}
        onChange={handleFileChange}
        className="sr-only"
      />

      {!selected ? (
        <div
          role="button"
          tabIndex={isBusy ? -1 : 0}
          aria-disabled={isBusy}
          onClick={openPicker}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openPicker();
            }
          }}
          onDragOver={(event) => {
            event.preventDefault();
            if (!isBusy) setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            "studio-pressable studio-hover-surface flex min-h-[168px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-7 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f59e0b]",
            isDragOver
              ? "border-[#22d3ee] bg-[#22d3ee]/8"
              : phase === "error"
                ? "border-[#f43f5e]/50 bg-[#f43f5e]/5"
                : "border-[#2f364a] bg-[#0c0e15]",
            isBusy && "pointer-events-none opacity-60",
          )}
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#222736] bg-[#11131a] text-[#22d3ee]">
            <ImageUp className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-medium text-[#f3f4f6]">
            Thả tệp ảnh vào đây hoặc bấm để chọn từ máy
          </p>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-[#94a3b8]">
            Ảnh được tải trực tiếp lên bucket riêng tư qua URL ký sẵn ngắn hạn trước khi tạo job.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#222736] bg-[#0c0e15] p-3.5">
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start">
            <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg border border-[#222736] bg-[#090a0f] sm:w-44">
              <Image
                src={selected.previewUrl}
                alt={`Xem trước ảnh ${selected.name}`}
                fill
                unoptimized
                className="object-cover"
              />
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p
                    title={selected.name}
                    className="truncate text-sm font-medium text-[#f3f4f6]"
                  >
                    {truncateMiddleFilename(selected.name, 42)}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-[#94a3b8]">
                    {selected.contentType} · {formatFileSize(selected.sizeBytes)}
                  </p>
                </div>

                {phase === "presigning_uploading" && (
                  <Badge variant="cyan" className="shrink-0">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Đang tải lên kho riêng tư…</span>
                  </Badge>
                )}
                {phase === "uploaded" && (
                  <Badge variant="success" className="shrink-0">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>Đã tải lên sẵn sàng</span>
                  </Badge>
                )}
                {phase === "error" && (
                  <Badge variant="danger" className="shrink-0">
                    <AlertCircle className="h-3 w-3" />
                    <span>Chưa hoàn tất tải lên</span>
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {phase === "error" && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isBusy}
                    onClick={onRetryUpload}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Thử tải lại</span>
                  </Button>
                )}

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={openPicker}
                >
                  <span>Đổi ảnh khác</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={onClearImage}
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#fda4af]" />
                  <span>Xoá</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#f43f5e]/35 bg-[#f43f5e]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#fda4af]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
