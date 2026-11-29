# Phase 5 — LocalDiffusersProvider

Giả định: model, GPU/VRAM, license và SLA local phải được xác nhận trước khi tải model hoặc triển khai.

## Mục tiêu
Render local qua cùng interface và lưu output trong MinIO.

## Việc cần làm
- [ ] Implement `LocalDiffusersProvider.submit/poll/cancel` và cấu hình `VIDEO_PROVIDER=local`.
- [ ] Chạy inference ngoài API process; quản lý queue, GPU concurrency, timeout và cleanup tệp tạm.
- [ ] Map tiến độ/lỗi/OOM/cancel về state chuẩn; tránh ghi output của job đã hủy.
- [ ] Upload artifact lên MinIO và lưu metadata cần thiết cho gallery.
- [ ] Test adapter bằng model/stub nhẹ; ghi tài liệu GPU/CPU và giới hạn vận hành.

## Tiêu chí hoàn thành
- [ ] Chuyển `mock|fal|local` bằng env; job local có thể hoàn thành/hủy mà không làm nghẽn API.
- [ ] OOM hoặc restart worker đưa job về trạng thái xử lý rõ ràng.

## Cách kiểm tra
- [ ] Chạy adapter tests và một job end-to-end trên máy phù hợp; thử cancel và thiếu VRAM.
- [ ] Chạy backend checks.
