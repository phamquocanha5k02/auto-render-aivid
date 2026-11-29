# Backend status

## Giai đoạn 1: auth, DB, MinIO, MockProvider, jobs

| Endpoint | Trạng thái |
| --- | --- |
| `POST /api/v1/auth/register` | Đã triển khai |
| `POST /api/v1/auth/login` | Đã triển khai |
| `GET /api/v1/auth/me` | Đã triển khai |
| `POST /api/v1/uploads/images/presign` | Đã triển khai |
| `POST /api/v1/jobs` | Đã triển khai |
| `GET /api/v1/jobs` | Đã triển khai |
| `GET /api/v1/jobs/{job_id}` | Đã triển khai |
| `POST /api/v1/jobs/{job_id}/cancel` | Đã triển khai |
| `POST /api/v1/jobs/{job_id}/retry` | Đã triển khai |

Giai đoạn 1 có migration ban đầu, reserve/refund credit để đáp ứng contract tạo job, Celery worker, MockProvider, MinIO private, presigned upload/download, kiểm tra quyền sở hữu và giới hạn request bằng Redis. MockProvider tạo video mẫu khi build Docker image. Chưa chạy kiểm thử tích hợp Docker/MinIO/PostgreSQL vì môi trường hiện không có lệnh `docker`.

## Giai đoạn 2: SSE

| Endpoint | Trạng thái |
| --- | --- |
| `GET /api/v1/jobs/{job_id}/events` | Đã triển khai: Bearer, kiểm tra quyền sở hữu và giới hạn kết nối trước stream; snapshot PostgreSQL, sự kiện tiến độ/terminal, heartbeat và tự đóng khi terminal. |

Worker và API huỷ job phát tín hiệu Redis sau commit. Stream subscribe trước khi đọc snapshot; các cập nhật bị lỡ tín hiệu được khôi phục bằng lần đọc PostgreSQL tiếp theo hoặc khi kết nối lại. Chưa kiểm thử tích hợp với Redis/PostgreSQL thật trong Docker ở môi trường hiện tại.

## Giai đoạn 3: credit ledger, quota và quản trị

| Endpoint | Trạng thái |
| --- | --- |
| `GET /api/v1/credits/balance` | Đã triển khai |
| `GET /api/v1/credits/transactions` | Đã triển khai (cursor pagination `created_at DESC, id DESC`) |
| `GET /api/v1/admin/users` | Đã triển khai (`role=admin`, cursor pagination) |
| `GET /api/v1/admin/users/{user_id}` | Đã triển khai (`AdminUser` kèm `credits_balance`) |
| `POST /api/v1/admin/users/{user_id}/credits` | Đã triển khai (audit `actor_user_id` + `reason`, `Idempotency-Key`, chống âm số dư, rate limit) |
| `GET /api/v1/admin/users/{user_id}/credits/transactions` | Đã triển khai |
| `GET /api/v1/admin/jobs` | Đã triển khai (lọc `user_id`, `status`, cursor pagination) |
| `GET /api/v1/admin/jobs/{job_id}` | Đã triển khai |
| `POST /api/v1/admin/jobs/{job_id}/cancel` | Đã triển khai (huỷ có điều kiện, hoàn credit một lần, phát SSE sau commit, huỷ provider best-effort) |

Giai đoạn 3 bổ sung migration `0002_credit_audit` (mở rộng `credit_transactions` cho `adjustment`, ràng buộc toàn vẹn sổ cái và index phân trang), giới hạn số job chạy đồng thời theo `MAX_CONCURRENT_JOBS` trả `429` + `Retry-After`, tự phục hồi TTL cho bộ đếm rate limit Redis, cấu hình `ADMIN_EMAILS` tuỳ chọn để cấp quyền admin khi đăng ký, chuẩn hoá chuỗi thời gian RFC 3339 UTC (`Z`), cùng bộ kiểm thử `pytest` cho phân quyền, idempotency race, hoàn credit idempotent và migration tiến/lùi.

## Giai đoạn 4: FalProvider

| Thành phần | Trạng thái |
| --- | --- |
| `FalProvider` (`submit` / `poll` / `cancel`) | Đã triển khai qua Fal Queue REST API (`VIDEO_PROVIDER=fal`), hỗ trợ cả `text_to_video` và `image_to_video` |
| Lưu trữ đầu vào / đầu ra | Đọc ảnh xác minh từ MinIO private, tải video hoàn thành về MinIO private trước khi commit `completed`, không gửi `FAL_KEY` sang CDN ngoài và không lưu URL tạm của Fal lâu dài |
| Điều phối worker & timeout | Hỗ trợ trạng thái `queued`/`processing` từ provider, retry lỗi mạng/5xx tạm thời có backoff, giới hạn `JOB_TIMEOUT_SECONDS` tự chuyển `failed` (`provider_timeout`) + hoàn credit một lần |

## Các giai đoạn sau

| Endpoint / chức năng | Giai đoạn | Trạng thái |
| --- | --- | --- |
| LocalDiffusersProvider | 5 | Chưa triển khai |
