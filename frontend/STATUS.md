# Tiến độ Frontend — AI Video Studio

Nhánh làm việc: `frontend-dev`

## Giai đoạn 1: Khung Layout + Auth + API Client + MSW — Hoàn thành

### Hạng mục đã triển khai
- **Cấu hình & Kiểu hợp đồng**:
  - Khởi tạo Next.js App Router (cổng `3000`), TypeScript `strict: true` (`noImplicitAny`, cấm `any` qua ESLint), Tailwind CSS v4, các primitive kiểu `shadcn/ui`, và Sonner `<Toaster />` dark-mode duy nhất tại `AppProviders`.
  - Sinh tự động `src/api/types.ts` từ `contracts/openapi.yaml` bằng `openapi-typescript`.
  - Thiết lập `.env.example` với `NEXT_PUBLIC_API_URL=http://localhost:8000` và `NEXT_PUBLIC_USE_MOCK=true` (không lưu bất kỳ API key/secret nào ở frontend).
- **Tầng API Client, State & SSE (`src/api/*`, `src/lib/*`)**:
  - `src/api/client.ts`: Gắn `Authorization: Bearer <access_token>`, chuẩn hoá mọi lỗi `{ error: { code, message } }`, đọc `Retry-After` khi gặp `429`, tự xoá phiên và điều hướng về `/login` khi nhận `401 unauthorized` (giữ nguyên lỗi tại chỗ với `401 invalid_credentials`).
  - `src/api/idempotency.ts`: Sinh và giữ nguyên `Idempotency-Key` (`8..128` ký tự) khi thử lại cùng payload do lỗi mạng, xoay key mới khi đổi payload hoặc hoàn tất.
  - `src/api/sse.ts` & `src/lib/job-state.ts`: Đọc `GET /api/v1/jobs/{job_id}/events` qua `fetch` streaming (`ReadableStream` + `TextDecoder` + `AbortController`), bỏ qua `: ping`, chỉ áp dụng cập nhật khi `job.version` tăng chặt, đóng stream ngay ở trạng thái terminal (`completed`, `failed`, `cancelled`).
  - Các module API tách riêng theo miền: `auth.ts`, `uploads.ts` (presigned `PUT` với đúng signed headers), `jobs.ts`, `credits.ts`, `admin.ts`.
- **Tầng MSW độc lập (`src/mocks/*`)**:
  - Giả lập đầy đủ tất cả endpoint REST và stream `text/event-stream` theo đúng `contracts/openapi.yaml` và `contracts/realtime.md`.
  - Có sẵn 2 tài khoản mẫu để kiểm thử: User thường (`demo@studio.local` / `studio-demo-1234`) và Admin (`admin@studio.local` / `studio-admin-1234`).
- **Giao diện Xác thực & Khung Dark Studio (`src/components/*`, `src/app/*`)**:
  - Màn hình `/login` và `/register` (đăng ký `201` không tự đăng nhập theo đúng contract, chuyển sang `/login` kèm thông báo).
  - Khung `StudioShell` (`100dvh`, responsive mobile drawer, chữ input `>= 16px` trên cảm ứng tránh tự zoom, khoá hover dính bằng `@media (hover: hover) and (pointer: fine)`).
  - `TopBar` hiển thị trực tiếp số dư credit (có trạng thái loading skeleton & nút thử lại khi lỗi) và `AuthGuard` bảo vệ các trang yêu cầu đăng nhập / quyền `admin`.

### Kiểm tra chất lượng (Pass)
- `npm run lint` (`eslint src`): Pass (0 lỗi, 0 cảnh báo)
- `npm run typecheck` (`tsc --noEmit`): Pass (0 lỗi)
- `npm test` (14/14 test đơn vị & tích hợp MSW/SSE): Pass

---

## Các giai đoạn tiếp theo
- [ ] **Giai đoạn 2**: Trang tạo video (`/create` — tab Text-to-Video / Image-to-Video, presigned upload, hiển thị thông tin credit; xem ghi chú đề xuất hợp đồng tại `CONTRACT_REQUESTS.md`).
- [ ] **Giai đoạn 3**: Tiến độ SSE trực tiếp + Thư viện video (`/gallery` phân trang cursor, lọc trạng thái) + Trang chi tiết job (`/jobs/[jobId]`, cancel, retry tạo job mới, làm mới `output_url` hết hạn).
- [ ] **Giai đoạn 4**: Trang số dư & lịch sử giao dịch credit (`/credits`) + Khu vực quản trị (`/admin/users`, `/admin/jobs`, điều chỉnh credit có `reason` và `Idempotency-Key`).
