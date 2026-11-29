import type { components } from "@/api/types";
import { ApiClientError, apiRequest } from "@/api/client";

export type PresignImageRequest = components["schemas"]["PresignImageRequest"];
export type PresignImageResponse = components["schemas"]["PresignImageResponse"];

export function presignImageUpload(
  payload: PresignImageRequest,
  signal?: AbortSignal,
): Promise<PresignImageResponse> {
  return apiRequest<PresignImageResponse>("/uploads/images/presign", {
    method: "POST",
    body: payload,
    signal,
  });
}

/**
 * PUT file directly to private bucket presigned URL using exact signed headers.
 * Never attaches Authorization Bearer or logs upload_url.
 */
export async function uploadToPresignedUrl(
  presigned: PresignImageResponse,
  file: Blob,
  signal?: AbortSignal,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(presigned.upload_url, {
      method: presigned.method,
      headers: presigned.headers,
      body: file,
      signal,
    });
  } catch {
    throw new ApiClientError({
      status: 0,
      code: "upload_network_error",
      message: "Tải ảnh lên kho lưu trữ thất bại. Hãy thử lại.",
    });
  }

  if (!response.ok) {
    throw new ApiClientError({
      status: response.status,
      code: "upload_failed",
      message: "Kho lưu trữ từ chối tệp ảnh tải lên. Hãy chọn lại ảnh và thử lại.",
    });
  }
}
