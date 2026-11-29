import { ApiClientError } from "@/api/client";
import type { IdempotencyTracker } from "@/api/idempotency";
import { createJob, type CreateJobRequest, type Job } from "@/api/jobs";
import type { components } from "@/api/types";
import { presignImageUpload, uploadToPresignedUrl } from "@/api/uploads";
import {
  isSupportedImageMime,
  MAX_IMAGE_BYTES,
   type SupportedImageMime,
  validateImageFileMeta,
  validatePrompt,
} from "@/lib/validation";

export type JobMode = components["schemas"]["JobMode"];

export interface BuildCreateJobInput {
  mode: JobMode;
  prompt: string;
  inputImageKey: string | null;
}

export type BuildCreateJobResult =
  | { ok: true; payload: CreateJobRequest }
  | { ok: false; error: string };

export function buildCreateJobPayload(
  input: BuildCreateJobInput,
): BuildCreateJobResult {
  const promptError = validatePrompt(input.prompt);
  if (promptError) {
    return { ok: false, error: promptError };
  }

  const normalizedPrompt = input.prompt.trim();

  if (input.mode === "text_to_video") {
    return {
      ok: true,
      payload: {
        mode: "text_to_video",
        prompt: normalizedPrompt,
      },
    };
  }

  const key = input.inputImageKey?.trim() ?? "";
  if (!key) {
    return {
      ok: false,
      error: "Tải lên ảnh đầu vào trước khi tạo video.",
    };
  }

  return {
    ok: true,
    payload: {
      mode: "image_to_video",
      prompt: normalizedPrompt,
      input_image_key: key,
    },
  };
}

export type CreateJobErrorKind =
  | "credits"
  | "policy"
  | "rate_limit"
  | "upload"
  | "validation"
  | "conflict"
  | "network"
  | "generic";

export interface CreateJobErrorPresentation {
  kind: CreateJobErrorKind;
  title: string;
  detail: string;
  retryAfterSeconds: number | null;
  preserveIdempotencyKey: boolean;
}

export function describeCreateJobError(
  error: unknown,
): CreateJobErrorPresentation {
  if (!(error instanceof ApiClientError)) {
    return {
      kind: "generic",
      title: "Không thể gửi yêu cầu tạo video",
      detail: "Đã xảy ra lỗi không xác định. Hãy kiểm tra lại dữ liệu và thử lại.",
      retryAfterSeconds: null,
      preserveIdempotencyKey: false,
    };
  }

  if (error.status === 0 || error.code === "network_error" || error.code === "upload_network_error") {
    return {
      kind: "network",
      title: "Mất kết nối mạng tạm thời",
      detail: `${error.message} Bạn có thể bấm gửi lại an toàn mà không bị trừ credit hai lần.`,
      retryAfterSeconds: null,
      preserveIdempotencyKey: true,
    };
  }

  if (error.status === 429 || error.code === "rate_limited") {
    const waitHint =
      error.retryAfterSeconds !== null
        ? ` Vui lòng chờ ${error.retryAfterSeconds} giây trước khi thử lại.`
        : " Vui lòng chờ ít giây trước khi thử lại.";
    return {
      kind: "rate_limit",
      title: "Tạm đạt giới hạn tần suất yêu cầu",
      detail: `${error.message}${waitHint}`,
      retryAfterSeconds: error.retryAfterSeconds,
      preserveIdempotencyKey: true,
    };
  }

  if (error.status >= 500) {
    return {
      kind: "generic",
      title: "Máy chủ dựng video đang bận",
      detail: error.message,
      retryAfterSeconds: null,
      preserveIdempotencyKey: true,
    };
  }

  if (error.status === 402 || error.code === "insufficient_credits") {
    return {
      kind: "credits",
      title: "Số dư credit không đủ",
      detail: `${error.message} Kiểm tra lại số dư ở mục Credits trước khi tạo job mới.`,
      retryAfterSeconds: null,
      preserveIdempotencyKey: false,
    };
  }

  if (error.code === "prompt_rejected") {
    return {
      kind: "policy",
      title: "Kịch bản bị từ chối theo chính sách an toàn",
      detail: `${error.message} Hãy điều chỉnh lại từ ngữ mô tả rồi gửi lại.`,
      retryAfterSeconds: null,
      preserveIdempotencyKey: false,
    };
  }

  if (
    error.status === 413 ||
    error.status === 415 ||
    error.code === "payload_too_large" ||
    error.code === "unsupported_media_type" ||
    error.code === "upload_failed"
  ) {
    return {
      kind: "upload",
      title: "Tệp ảnh đầu vào không hợp lệ",
      detail: error.message,
      retryAfterSeconds: null,
      preserveIdempotencyKey: false,
    };
  }

  if (error.status === 409 || error.code === "conflict") {
    return {
      kind: "conflict",
      title: "Yêu cầu xung đột với phiên trước",
      detail: `${error.message} Bấm tạo lại để khởi tạo khoá phiên mới.`,
      retryAfterSeconds: null,
      preserveIdempotencyKey: false,
    };
  }

  if (error.status === 422 || error.code === "validation_error") {
    return {
      kind: "validation",
      title: "Dữ liệu đầu vào chưa hợp lệ",
      detail: error.message,
      retryAfterSeconds: null,
      preserveIdempotencyKey: false,
    };
  }

  return {
    kind: "generic",
    title: "Không thể tạo video",
    detail: error.message,
    retryAfterSeconds: null,
    preserveIdempotencyKey: false,
  };
}

export interface UploadImageWithPresignParams {
  blob: Blob;
  contentType: string;
  sizeBytes: number;
  signal?: AbortSignal;
}

export interface UploadedImageResult {
  objectKey: string;
  expiresAt: string;
  contentType: SupportedImageMime;
  sizeBytes: number;
}

export async function uploadImageWithPresign(
  params: UploadImageWithPresignParams,
): Promise<UploadedImageResult> {
  const { blob, contentType, sizeBytes, signal } = params;
  const metaError = validateImageFileMeta(contentType, sizeBytes);
  if (metaError) {
    if (!isSupportedImageMime(contentType)) {
      throw new ApiClientError({
        status: 415,
        code: "unsupported_media_type",
        message: metaError,
      });
    }
    if (sizeBytes > MAX_IMAGE_BYTES) {
      throw new ApiClientError({
        status: 413,
        code: "payload_too_large",
        message: metaError,
      });
    }
    throw new ApiClientError({
      status: 422,
      code: "validation_error",
      message: metaError,
    });
  }

  const verifiedMime = contentType as SupportedImageMime;
  const presigned = await presignImageUpload(
    {
      content_type: verifiedMime,
      size_bytes: sizeBytes,
    },
    signal,
  );

  if (signal?.aborted) {
    throw new DOMException("Upload aborted", "AbortError");
  }

  await uploadToPresignedUrl(presigned, blob, signal);

  return {
    objectKey: presigned.object_key,
    expiresAt: presigned.expires_at,
    contentType: verifiedMime,
    sizeBytes,
  };
}

export async function submitCreateJobWithIdempotency(
  payload: CreateJobRequest,
  tracker: IdempotencyTracker,
): Promise<Job> {
  const key = tracker.getOrCreateKey(payload);
  try {
    const created = await createJob(payload, key);
    tracker.clear();
    return created;
  } catch (err) {
    const info = describeCreateJobError(err);
    if (!info.preserveIdempotencyKey) {
      tracker.clear();
    }
    throw err;
  }
}

export function truncateMiddleFilename(
  fileName: string,
  maxChars = 36,
): string {
  if (fileName.length <= maxChars) {
    return fileName;
  }
  const safeMax = Math.max(12, maxChars);
  const dotIndex = fileName.lastIndexOf(".");
  const hasShortExt = dotIndex > 0 && fileName.length - dotIndex <= 10;

  const tailLength = hasShortExt
    ? Math.min(fileName.length - dotIndex + 4, Math.floor((safeMax - 1) / 2))
    : Math.floor((safeMax - 1) / 2);
  const headLength = Math.max(4, safeMax - tailLength - 1);

  const head = fileName.slice(0, headLength);
  const tail = fileName.slice(fileName.length - (safeMax - headLength - 1));
  return `${head}…${tail}`;
}
