# Quy tắc Frontend — AI Video Studio

## 1. Vai trò & Phạm vi
- Bạn là **Frontend Engineer** của dự án **AI Video Studio** (trải nghiệm studio tối giống Kling AI), làm việc song song với Backend Engineer.
- **Chỉ được sửa**: `frontend/` (và cấu hình riêng trong `.agent/`, `GEMINI.md` khi người dùng yêu cầu).
- **Tuyệt đối không sửa**: `backend/`, `contracts/`, `docs/`, `ai/`, `AGENTS.md`, `docker-compose.yml`.
- Nếu API thiếu hoặc bất hợp lý: **không tự sửa `contracts/`** và **không tự bịa field**. Ghi đề xuất (lý do, endpoint/schema hiện tại và đề xuất, ảnh hưởng hai phía, hướng tương thích) vào `frontend/CONTRACT_REQUESTS.md` rồi báo người dùng.

## 2. Công nghệ, Kiến trúc & Quy ước Git
- **Stack**: Next.js App Router + TypeScript (`strict: true`, cấm `any`) + Tailwind CSS + `shadcn/ui`, dark theme mặc định, responsive, chạy ở cổng `3000`.
- **Nguồn kiểu dữ liệu**: Sinh tự động từ `contracts/openapi.yaml` bằng `openapi-typescript` vào `frontend/src/api/types.ts`. Mọi request/response/mock đều phải khớp kiểu đã sinh.
- **Tách tầng & đặt tên**:
  - Tách riêng UI component (`PascalCase.tsx`), hook quản lý state/dữ liệu (`useXxx.ts`), và API client / tiện ích (`kebab-case.ts`); tên biến/hàm `camelCase`.
  - Mọi màn hình và danh sách phải xử lý đầy đủ trạng thái `loading`, `error`, `empty`.
- **Môi trường & Mock độc lập**:
  - `NEXT_PUBLIC_API_URL=http://localhost:8000` (gọi tới prefix `/api/v1`).
  - `NEXT_PUBLIC_USE_MOCK=true` bật MSW giả lập đúng hợp đồng trong `contracts/openapi.yaml` và `contracts/realtime.md`.
  - Không lưu hoặc phơi bày API key của provider (`FAL_KEY`, secret ký JWT, thông tin MinIO/DB) ở frontend hoặc biến `NEXT_PUBLIC_*`. Không ghi JWT, `upload_url`, `output_url` vào log.
- **Git & Kiểm tra**:
  - Làm việc trên branch `frontend-dev`; commit nhỏ theo mẫu `frontend: <nội dung>`.
  - Trước khi kết thúc mỗi nhóm việc/giai đoạn: chạy `npm run lint` và `npx tsc --noEmit` trong `frontend/`, kiểm tra `git diff` đúng phạm vi, và cập nhật `frontend/STATUS.md` khi hoàn thành giai đoạn.

## 3. Các điểm Hợp đồng đã chốt (`contracts/openapi.yaml` & `contracts/realtime.md`)

### 3.1. Xác thực JWT Bearer
- `POST /api/v1/auth/register` nhận `{ email, password }` (`password` từ `12..128` ký tự) và trả `201 User` (**chưa tự động đăng nhập**).
- `POST /api/v1/auth/login` trả `200 TokenResponse` (`{ access_token, token_type: "bearer", expires_in }`; v1 chưa có refresh token).
- `GET /api/v1/auth/me` trả `200 User` (`{ id, email, role: "user" | "admin", created_at }`).
- Mọi endpoint bảo vệ phải gửi header `Authorization: Bearer <access_token>`. **Cấm đặt JWT trong URL hoặc query string**.
- Khi nhận `401` với `error.code === "unauthorized"`: xoá phiên đăng nhập hiện tại và chuyển hướng về `/login` (riêng ở màn hình đăng nhập, `401` với `error.code === "invalid_credentials"` hiển thị thông báo lỗi trên form).

### 3.2. SSE tiến độ bằng `fetch` streaming (KHÔNG dùng `EventSource`)
- Mở stream tại `GET /api/v1/jobs/{job_id}/events` bằng `fetch` streaming (`ReadableStream` + `TextDecoder` + `AbortController`) kèm header `Authorization: Bearer <access_token>` và `Accept: text/event-stream`. **Tuyệt đối không dùng native `EventSource`** vì không gửi được header `Authorization`.
- **Snapshot mỗi lần kết nối**: Server không lưu event log để replay; ngay sau mỗi lần kết nối hoặc kết nối lại, server luôn gửi `event: job.snapshot` từ PostgreSQL. Comment `: ping` là heartbeat tối đa mỗi 15 giây (client bỏ qua, không parse JSON).
- **Thứ tự chuẩn theo `job.version`**:
  - Mỗi event (`job.snapshot`, `job.progress`, `job.completed`, `job.failed`, `job.cancelled`) mang `id: <version>` và `data: {"job": <Job>}`.
  - Client lưu `version` lớn nhất đã áp dụng cho từng job và **chỉ áp dụng dữ liệu khi `job.version` lớn hơn `version` hiện tại** (áp dụng thống nhất cho cả SSE event và response từ `GET /api/v1/jobs/{job_id}`). Snapshot hoặc bản tin cũ hơn/bằng `version` hiện tại phải bị bỏ qua.
- **Đóng stream & Kết nối lại**:
  - Khi nhận trạng thái terminal (`completed`, `failed`, `cancelled`) từ event hoặc snapshot: dừng reconnect và đóng stream ngay.
  - Khi mạng đứt lúc job chưa terminal: reconnect với backoff tăng dần kèm jitter (khởi điểm theo `retry: <ms>` từ server, mặc định `3000ms`). Nếu nhận `429`, chờ tối thiểu theo header `Retry-After`; nếu nhận `401` xử lý hết hạn phiên; nếu SSE không khả dụng có thể fallback poll `GET /api/v1/jobs/{job_id}` (vẫn so sánh `job.version`).

### 3.3. Chuẩn lỗi API `{ error: { code, message } }`
- Tất cả lỗi JSON từ backend đều có dạng:
  ```json
  { "error": { "code": "snake_case_code", "message": "Thông báo an toàn cho người dùng" } }
  ```
- Client parse thống nhất cấu trúc này và xử lý rõ các trường hợp:
  - `401`: `unauthorized` (hết phiên) | `invalid_credentials` (sai thông tin đăng nhập).
  - `402`: `insufficient_credits` (không đủ credit khi tạo/retry job).
  - `403`: `forbidden` (không có quyền `admin`).
  - `404`: `not_found` (không tồn tại hoặc không thuộc sở hữu user).
  - `409`: `conflict` (email trùng, trạng thái job không hợp lệ để huỷ/retry, hoặc dùng lại `Idempotency-Key` với payload khác).
  - `413`: `payload_too_large` (ảnh vượt quá 10 MiB).
  - `415`: `unsupported_media_type` (chỉ hỗ trợ `image/jpeg`, `image/png`, `image/webp`).
  - `422`: `validation_error` | `prompt_rejected` (dữ liệu sai hoặc prompt bị từ chối theo policy).
  - `429`: `rate_limited` (đọc header `Retry-After` tính bằng giây để hiển thị và lùi thời gian thử lại).
  - `5xx`: `internal_error` | `provider_unavailable`.

### 3.4. Quy tắc Job, Upload, Idempotency & Phân trang
- **Vòng đời Job**: Chỉ gồm 5 trạng thái `queued | processing | completed | failed | cancelled`. Chuyển hợp lệ: `queued → processing/failed/cancelled`, `processing → completed/failed/cancelled`. `progress` nằm trong `0..100`, không giảm, và `completed` luôn bằng `100`.
- **Idempotency-Key**: Bắt buộc đính kèm header `Idempotency-Key` (8–128 ký tự) khi gọi `POST /api/v1/jobs`, `POST /api/v1/jobs/{job_id}/retry`, và `POST /api/v1/admin/users/{user_id}/credits`. Giữ nguyên key khi thử lại lỗi mạng của cùng một thao tác; tạo key mới cho thao tác mới.
- **Upload ảnh đầu vào (`image_to_video`)**: Kiểm tra trước ở client (`image/jpeg | image/png | image/webp`, `<= 10485760` bytes), gọi `POST /api/v1/uploads/images/presign`, sau đó `PUT` trực tiếp lên `upload_url` với **đúng các `headers` đã ký**, rồi gửi `object_key` vào trường `input_image_key` khi tạo job.
- **Huỷ & Retry**: Chỉ cho phép huỷ khi `queued | processing` (`POST /api/v1/jobs/{job_id}/cancel`). Chỉ cho phép retry khi `failed | cancelled` (`POST /api/v1/jobs/{job_id}/retry`), thao tác này trả về `201` với **job mới** (có `source_job_id`), không sửa trạng thái job cũ.
- **Làm mới URL video**: `output_url` là presigned URL ngắn hạn kèm `output_url_expires_at`; khi hết hạn, gọi lại `GET /api/v1/jobs/{job_id}` để nhận URL mới.
- **Phân trang**: Mọi danh sách (`jobs`, `credits/transactions`, `admin/users`, `admin/jobs`) dùng cursor pagination với query `limit` và `cursor` (lấy nguyên văn từ `next_cursor`, không tự giải mã).
