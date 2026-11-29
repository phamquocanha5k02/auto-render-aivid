# Phase 1 — Nền tảng tạo job

Giả định: chi tiết request/response và auth sẽ theo `contracts/` sau khi được duyệt; checklist dưới đây không tự định nghĩa contract.

## Mục tiêu
Tạo job text-to-video/image-to-video chạy được với MockProvider từ API đến MinIO.

## Việc cần làm
- [ ] Dựng FastAPI, SQLAlchemy 2.0, Alembic, PostgreSQL, Celery/Redis, MinIO và `docker-compose.yml`.
- [ ] Tạo auth, users, ownership check và migration cho users/jobs.
- [ ] Thiết kế `VideoProvider` và MockProvider; chọn qua `VIDEO_PROVIDER=mock`.
- [ ] Tạo API submit/get/list/cancel job; validate prompt, ảnh và tham số theo contract.
- [ ] Enqueue worker, cập nhật trạng thái hợp lệ, lưu output vào MinIO bằng object key private.
- [ ] Thêm test auth, job lifecycle, cancel và lỗi provider.

## Tiêu chí hoàn thành
- [ ] User đăng nhập tạo và xem chỉ job của mình; job mock hoàn thành có output truy cập được qua URL ký sẵn.
- [ ] `queued → processing → completed/failed/cancelled` không có chuyển trạng thái sai.

## Cách kiểm tra
- [ ] `docker compose up` và chạy migration; gọi API tạo, xem, hủy job bằng hai user.
- [ ] Chạy `ruff check backend` và `pytest backend`.
