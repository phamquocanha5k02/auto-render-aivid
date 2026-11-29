import { http, HttpResponse } from "msw";
import type { components } from "@/api/types";
import { isSupportedImageMime, MAX_IMAGE_BYTES } from "@/lib/validation";
import { authenticateRequest, errorJson, mockDb } from "@/mocks/store";

type PresignImageRequest = components["schemas"]["PresignImageRequest"];
type PresignImageResponse = components["schemas"]["PresignImageResponse"];

const EXT_BY_MIME: Record<PresignImageRequest["content_type"], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const uploadsHandlers = [
  http.post("*/api/v1/uploads/images/presign", async ({ request }) => {
    const auth = authenticateRequest(request);
    if ("response" in auth) return auth.response;

    let body: Partial<PresignImageRequest>;
    try {
      body = (await request.json()) as Partial<PresignImageRequest>;
    } catch {
      return errorJson(422, "validation_error", "Dữ liệu yêu cầu tải ảnh không hợp lệ.");
    }

    if (!body.content_type || !isSupportedImageMime(body.content_type)) {
      return errorJson(415, "unsupported_media_type", "Định dạng ảnh không hỗ trợ.");
    }
    if (typeof body.size_bytes !== "number" || !Number.isInteger(body.size_bytes) || body.size_bytes < 1) {
      return errorJson(422, "validation_error", "Kích thước ảnh không hợp lệ.");
    }
    if (body.size_bytes > MAX_IMAGE_BYTES) {
      return errorJson(413, "payload_too_large", "Ảnh quá lớn (tối đa 10 MiB).");
    }

    const ext = EXT_BY_MIME[body.content_type];
    const objectKey = `inputs/${auth.user.id}/${crypto.randomUUID()}.${ext}`;
    mockDb.uploads.set(objectKey, {
      userId: auth.user.id,
      contentType: body.content_type,
      sizeBytes: body.size_bytes,
      uploaded: false,
    });

    const origin = new URL(request.url).origin;
    const response: PresignImageResponse = {
      upload_url: `${origin}/mock-storage/${encodeURIComponent(objectKey)}`,
      method: "PUT",
      headers: {
        "Content-Type": body.content_type,
      },
      object_key: objectKey,
      expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    };

    return HttpResponse.json(response, { status: 201 });
  }),

  http.put("*/mock-storage/:encodedKey", async ({ params, request }) => {
    const rawKey = String(params.encodedKey ?? "");
    const objectKey = decodeURIComponent(rawKey);
    const record = mockDb.uploads.get(objectKey);
    if (!record) {
      return new HttpResponse(null, { status: 404 });
    }

    const contentType = request.headers.get("Content-Type");
    if (contentType !== record.contentType) {
      return new HttpResponse(null, { status: 403 });
    }

    await request.arrayBuffer();
    record.uploaded = true;
    return new HttpResponse(null, { status: 200 });
  }),
];
