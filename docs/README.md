# AI Video Studio

Giả định: các file ứng dụng, `docker-compose.yml`, `.env.example` và nội dung `contracts/` sẽ được thêm trong các giai đoạn triển khai; lệnh bên dưới áp dụng khi chúng đã tồn tại.

Web app tạo video từ prompt (text-to-video) hoặc ảnh + prompt (image-to-video). Next.js/TypeScript/Tailwind/shadcn/ui phục vụ giao diện; FastAPI, Celery/Redis, PostgreSQL và MinIO xử lý job. SSE gửi tiến độ realtime. `VIDEO_PROVIDER=mock|fal|local` chọn engine render.

## Chạy local (Windows PowerShell)
1. Tạo `.env` từ `.env.example`, đặt credentials local; dùng `VIDEO_PROVIDER=mock` để phát triển không cần key ngoài.
2. Tại thư mục gốc chạy `docker compose up`.
3. Chạy Alembic migration theo hướng dẫn trong `backend/` khi backend được triển khai.
4. Mở URL frontend/API do Docker Compose công bố; không giả định port trước khi có compose file.

## Tài liệu
- Luồng hệ thống: [architecture.md](architecture.md).
- Kế hoạch giai đoạn: [ai/plans/](../ai/plans/).
- Quy tắc làm việc: [AGENTS.md](../AGENTS.md) và [ai/rules/](../ai/rules/).
- API công khai: [contracts/](../contracts/) (chỉ đọc).
