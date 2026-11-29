# Phase 4 — FalProvider

Giả định: model Fal, giá và giới hạn media do người duyệt chọn; key chỉ đặt ở backend env.

## Mục tiêu
Chạy job thực qua Fal mà không đổi API job.

## Việc cần làm
- [ ] Implement `FalProvider.submit/poll/cancel` theo `ai/references/provider-interface.md`.
- [ ] Map trạng thái/lỗi Fal về job state chuẩn; timeout, retry có backoff và idempotency.
- [ ] Lấy output Fal về MinIO private; không lưu URL ngoài làm output bền vững.
- [ ] Cấu hình `VIDEO_PROVIDER=fal`, key và model trong `.env.example` bằng placeholder.
- [ ] Test adapter với response giả và kiểm tra cancel/poll thất bại.

## Tiêu chí hoàn thành
- [ ] Đổi provider qua env không cần đổi router/service; output có thể xem từ MinIO.
- [ ] Secret không xuất hiện ở client/log/SSE.

## Cách kiểm tra
- [ ] Chạy adapter tests; với key thử nghiệm, tạo 1 job thật và xác nhận trạng thái/output/cost.
- [ ] Chạy backend checks.
