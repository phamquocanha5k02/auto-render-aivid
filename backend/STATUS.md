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

## Các giai đoạn sau

| Endpoint / chức năng | Giai đoạn | Trạng thái |
| --- | --- | --- |
| `GET /api/v1/credits/balance`, `GET /api/v1/credits/transactions` | 3 | Chưa triển khai |
| Các endpoint `/api/v1/admin/*`, quota nâng cao | 3 | Chưa triển khai |
| FalProvider | 4 | Chưa triển khai |
| LocalDiffusersProvider | 5 | Chưa triển khai |
