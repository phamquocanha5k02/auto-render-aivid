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

## Các giai đoạn sau

| Endpoint / chức năng | Giai đoạn | Trạng thái |
| --- | --- | --- |
| `GET /api/v1/jobs/{job_id}/events` (SSE) | 2 | Chưa triển khai |
| `GET /api/v1/credits/balance`, `GET /api/v1/credits/transactions` | 3 | Chưa triển khai |
| Các endpoint `/api/v1/admin/*`, quota nâng cao | 3 | Chưa triển khai |
| FalProvider | 4 | Chưa triển khai |
| LocalDiffusersProvider | 5 | Chưa triển khai |
