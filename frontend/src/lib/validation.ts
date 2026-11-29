import type { components } from "@/api/types";

export type SupportedImageMime = components["schemas"]["PresignImageRequest"]["content_type"];

export const MAX_EMAIL_LENGTH = 320;
export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;
export const MAX_PROMPT_LENGTH = 2000;
export const MAX_IMAGE_BYTES = 10_485_760; // 10 MiB
export const MIN_REASON_LENGTH = 3;
export const MAX_REASON_LENGTH = 500;
export const MAX_ADJUST_AMOUNT = 1_000_000;

export const ALLOWED_IMAGE_MIME_TYPES: readonly SupportedImageMime[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return "Nhập địa chỉ email của bạn.";
  if (trimmed.length > MAX_EMAIL_LENGTH) {
    return `Email tối đa ${MAX_EMAIL_LENGTH} ký tự.`;
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return "Địa chỉ email chưa đúng định dạng.";
  }
  return null;
}

export function validateLoginInput(email: string, password: string): string | null {
  const emailError = validateEmail(email);
  if (emailError) return emailError;
  if (!password) return "Nhập mật khẩu để tiếp tục.";
  return null;
}

export function validateRegisterInput(email: string, password: string): string | null {
  const emailError = validateEmail(email);
  if (emailError) return emailError;
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Mật khẩu cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Mật khẩu tối đa ${MAX_PASSWORD_LENGTH} ký tự.`;
  }
  return null;
}

export function validatePrompt(prompt: string): string | null {
  const trimmed = prompt.trim();
  if (trimmed.length < 1) {
    return "Nhập mô tả cảnh quay trước khi tạo video.";
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return `Mô tả tối đa ${MAX_PROMPT_LENGTH} ký tự.`;
  }
  return null;
}

export function isSupportedImageMime(mime: string): mime is SupportedImageMime {
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
}

export function validateImageFileMeta(mimeType: string, sizeBytes: number): string | null {
  if (!isSupportedImageMime(mimeType)) {
    return "Chỉ hỗ trợ định dạng ảnh JPEG, PNG hoặc WebP.";
  }
  if (sizeBytes < 1) {
    return "Tệp ảnh rỗng, hãy chọn tệp khác.";
  }
  if (sizeBytes > MAX_IMAGE_BYTES) {
    return "Ảnh vượt giới hạn 10 MiB.";
  }
  return null;
}

export function validateAdjustCredits(amount: number, reason: string): string | null {
  if (!Number.isInteger(amount) || amount === 0) {
    return "Số credit điều chỉnh phải là số nguyên khác 0.";
  }
  if (amount < -MAX_ADJUST_AMOUNT || amount > MAX_ADJUST_AMOUNT) {
    return "Số credit điều chỉnh vượt phạm vi cho phép.";
  }
  const trimmedReason = reason.trim();
  if (trimmedReason.length < MIN_REASON_LENGTH) {
    return `Lý do cần ít nhất ${MIN_REASON_LENGTH} ký tự.`;
  }
  if (trimmedReason.length > MAX_REASON_LENGTH) {
    return `Lý do tối đa ${MAX_REASON_LENGTH} ký tự.`;
  }
  return null;
}
