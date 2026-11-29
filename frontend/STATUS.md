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

## Giai đoạn 2: Trang Tạo Video (`/create`) — Hoàn thành

### Hạng mục đã triển khai
- **Logic thuần & Điều phối hợp đồng (`src/lib/create-job-flow.ts`, `src/hooks/useImageUpload.ts`, `src/hooks/useCreateVideoJob.ts`)**:
  - Sinh payload khớp chặt `CreateJobRequest` trong `contracts/openapi.yaml` (`TextJobRequest` chỉ gồm `{ mode, prompt }`; `ImageJobRequest` gồm `{ mode, prompt, input_image_key }`, không gửi thêm bất kỳ trường ngoài hợp đồng nào).
  - Kiểm tra ảnh phía client (`image/jpeg | image/png | image/webp`, `1..10485760` bytes) trước khi gọi `POST /api/v1/uploads/images/presign` và `PUT` trực tiếp lên `upload_url` với đúng signed `headers`, hỗ trợ `AbortController` và tự thu hồi `ObjectURL`.
  - Quản lý `Idempotency-Key` qua `IdempotencyTracker`: giữ nguyên khoá khi gặp lỗi mạng tạm thời / `429` / `5xx` để gửi lại an toàn không trừ credit hai lần, và xoay khoá mới sau khi tạo job thành công hoặc gặp lỗi nghiệp vụ (`402`, `409`, `422`).
  - Tự động phát sự kiện làm mới số dư credit (`triggerCreditBalanceRefresh`) ngay sau `201 Created`, xử lý đếm ngược `Retry-After` khi gặp `429 rate_limited` và hiển thị hướng dẫn rõ cho `402 insufficient_credits` / `422 prompt_rejected`.
- **Giao diện Bàn dựng Video Dark Studio (`src/components/create/*`, `src/components/ui/Textarea.tsx`, `src/app/(studio)/create/page.tsx`)**:
  - `ModeTabs`: Chuyển chế độ **Từ kịch bản văn bản (`text_to_video`)** và **Từ khung hình gốc (`image_to_video`)** trên nền `@radix-ui/react-tabs` hỗ trợ đầy đủ bàn phím.
  - `ImageUploadDropzone`: Vùng kéo-thả / chọn tệp ảnh, xem trước khung hình 16:9, rút gọn tên tệp dài ở giữa (`truncateMiddleFilename`) giữ nguyên phần mở rộng, báo trạng thái tải lên kho riêng tư và cho phép thử tải lại / đổi / xoá ảnh.
  - `VideoCreationStudio`: Khung soạn kịch bản có bộ đếm ký tự `tabular-nums` (`0 / 2.000`), gợi ý cảnh quay mẫu một chạm, chữ input `>= 16px` trên thiết bị cảm ứng chống tự zoom trên iOS.
  - `CreditSummaryPanel` & `RecentSubmittedJobCard`: Hiển thị số dư khả dụng trực tiếp (không chặn thao tác tạo job nếu endpoint số dư chưa sẵn sàng ở backend giai đoạn đầu), giải thích quy tắc tạm giữ/hoàn credit theo hợp đồng v1, và liệt kê các job vừa xếp hàng trong phiên kèm liên kết sang `/gallery`.

### Kiểm tra chất lượng (Pass)
- `npm run lint` (`eslint src`): Pass (0 lỗi, 0 cảnh báo)
- `npm run typecheck` (`tsc --noEmit`): Pass (0 lỗi)
- `npm test` (22/22 test đơn vị & tích hợp MSW/SSE/Upload/Idempotency): Pass

---

## Giai đoạn 3: Tiến độ SSE + Thư viện Video (`/gallery`) + Trang Chi tiết (`/jobs/[jobId]`) — Hoàn thành

### Hạng mục đã triển khai
- **Logic thuần & Hooks điều phối (`src/lib/gallery-and-detail.ts`, `src/hooks/useJobProgressStream.ts`, `src/hooks/useJobsGallery.ts`, `src/hooks/useJobDetail.ts`)**:
  - `mergeCursorJobPages` & `upsertJobInList`: Gộp phân trang cursor nguyên văn `next_cursor` không trùng lặp và chỉ áp dụng cập nhật khi `job.version` tăng chặt.
  - `shouldRefreshCompletedOutputUrl` & `mergeRefreshedJobRead`: Phát hiện sớm `output_url_expires_at` sắp hết hạn, gọi lại `GET /api/v1/jobs/{job_id}` để nhận URL ký sẵn mới ngay cả khi `version` giữ nguyên ở trạng thái `completed` nhưng vẫn loại bỏ mọi bản đọc cũ hơn (`version < current.version`).
  - `useJobProgressStream`: Kết nối `GET /api/v1/jobs/{job_id}/events` qua `fetch` streaming (`Authorization: Bearer`), tự động fallback sang chu kỳ `getJob` có kiểm soát nếu SSE mất kết nối và phát tín hiệu làm mới số dư credit ngay khi job chuyển sang `failed` hoặc `cancelled`.
  - `useJobsGallery` & `useJobDetail`: Phân trang cursor, lọc theo 5 trạng thái hợp đồng, theo dõi trực tiếp tối đa 3 job đang chạy trong thư viện, xử lý `POST /jobs/{id}/cancel` (`queued | processing`) và `POST /jobs/{id}/retry` kèm `IdempotencyTracker` (`failed | cancelled` → chuyển hướng sang job mới có `source_job_id`, giữ nguyên trạng thái terminal của job gốc).
- **Giao diện Thư viện & Chi tiết Job (`src/components/jobs/*`, `src/app/(studio)/gallery/page.tsx`, `src/app/(studio)/jobs/[jobId]/page.tsx`)**:
  - `JobProgressBar`: Dùng `transform: scaleX(...)` (`origin-left`) chạy trên compositor ở 60/120fps thay vì animate `width`, tôn trọng `prefers-reduced-motion`.
  - `VideoGalleryView` & `GalleryCard`: Bộ lọc trạng thái trượt ngang mượt trên di động (`touch-action: pan-x`), lưới thẻ video có đủ `loading` skeleton, `error`, `empty` và nút tải thêm theo `next_cursor`.
  - `JobDetailView` & `VideoPlayerCard`: Trình phát `<video controls playsInline preload="metadata">`, nút tải video, tự động/chủ động làm mới `output_url`, hiển thị `error_code` an toàn, liên kết ngược tới `source_job_id` và nối trực tiếp từ thẻ job vừa tạo ở `/create`.

### Kiểm tra chất lượng (Pass)
- `npm run lint` (`eslint src`): Pass (0 lỗi, 0 cảnh báo)
- `npm run typecheck` (`tsc --noEmit`): Pass (0 lỗi)
- `npm test` (29/29 test đơn vị & tích hợp MSW/SSE/Upload/Gallery/Cancel/Retry): Pass

---

## Giai đoạn 4: Số dư & Lịch sử Credit (`/credits`) + Khu vực Quản trị (`/admin/*`) — Hoàn thành

### Hạng mục đã triển khai
- **Logic thuần & Hooks điều phối (`src/lib/credits-and-admin.ts`, `src/hooks/useCreditLedger.ts`, `src/hooks/useAdminUsers.ts`, `src/hooks/useAdminJobs.ts`)**:
  - Định dạng biến động credit có dấu (`formatSignedCredits`), phân trang cursor chống trùng lặp (`mergeUniqueById`), kiểm tra điều chỉnh credit (`parseAdminAdjustInput` chặn số dư dự kiến âm trước khi gửi request và kiểm tra `reason` `3..500` ký tự), và kiểm tra định dạng `UUID` cho bộ lọc `user_id` (`isValidUuidFilter`).
  - `submitAdminCreditAdjustment`: Bảo vệ `POST /api/v1/admin/users/{user_id}/credits` bằng `IdempotencyTracker` — giữ nguyên `Idempotency-Key` khi gặp lỗi mạng tạm thời để không cộng/trừ trùng hai lần, và tự đồng bộ `TopBar` nếu quản trị viên điều chỉnh chính tài khoản của mình.
- **Giao diện Sổ cái Credit & Khu vực Quản trị (`src/components/credits/*`, `src/components/admin/*`, `src/app/(studio)/credits/page.tsx`, `src/app/(studio)/admin/*`)**:
  - `CreditsOverviewView` & `CreditTransactionList`: Hiển thị số dư khả dụng trực tiếp, giải thích 3 loại giao dịch (`reserve`, `refund`, `adjustment`), liên kết trực tiếp từ biến động `job_id` sang `/jobs/[jobId]`, hỗ trợ tải thêm theo `next_cursor`.
  - `AdminUsersView` (`/admin/users`): Bảng điều khiển 2 cột tra cứu tài khoản, xem sổ cái riêng của từng người dùng (`GET /admin/users/{user_id}/credits/transactions`), điều chỉnh cộng/trừ credit kèm xem trước số dư sau điều chỉnh và liên kết nhảy thẳng sang danh sách job của người dùng đó.
  - `AdminJobsView` (`/admin/jobs`): Giám sát job toàn hệ thống, lọc theo `user_id` (hỗ trợ query `?user_id=...`) và `status`, hộp thoại kiểm tra chi tiết (`GET /admin/jobs/{job_id}`) và nút huỷ khẩn cấp (`POST /admin/jobs/{job_id}/cancel`) kèm hoàn credit cho chủ sở hữu.

### Kiểm tra chất lượng (Pass)
- `npm run lint` (`eslint src`): Pass (0 lỗi, 0 cảnh báo)
- `npm run typecheck` (`tsc --noEmit`): Pass (0 lỗi)
- `npm test` (36/36 test đơn vị & tích hợp MSW trên toàn bộ 4 giai đoạn): Pass
- `npm run build` (`next build`): Pass

---

## Tổng kết Frontend
- [x] **Giai đoạn 1**: Khung Layout + Auth + API Client + MSW
- [x] **Giai đoạn 2**: Trang tạo video (`/create` — Text/Image-to-Video, presigned PUT, quản lý `Idempotency-Key`)
- [x] **Giai đoạn 3**: Tiến độ SSE trực tiếp + Thư viện video (`/gallery`) + Trang chi tiết job (`/jobs/[jobId]`)
- [x] **Giai đoạn 4**: Trang số dư & lịch sử credit (`/credits`) + Khu vực quản trị (`/admin/users`, `/admin/jobs`)
