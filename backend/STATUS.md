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

## Giai đoạn 5: LocalDiffusersProvider

| Thành phần | Trạng thái |
| --- | --- |
| `LocalDiffusersProvider` (`submit` / `poll` / `cancel`) | Đã triển khai (`VIDEO_PROVIDER=local`), hỗ trợ cả `text_to_video` (`LOCAL_T2V_MODEL`) và `image_to_video` (`LOCAL_I2V_MODEL`) |
| Thực thi ngoài API process & GPU concurrency | Tách inference sang tiến trình con độc lập (`app.providers.local_runner`), điều phối hàng đợi và khoá slot GPU qua Redis (`LOCAL_MAX_CONCURRENCY`), chia sẻ thư mục tạm `local_work` giữa API và worker |
| Xử lý tiến độ, cancel, OOM, crash & dọn tệp tạm | Ghi tiến độ nguyên tử theo từng denoising step, kiểm tra `cancel.flag` giữa các step để dừng sớm, không ghi video lên MinIO khi job đã huỷ, bắt `OutOfMemoryError` -> `provider_oom`, phát hiện tiến trình con chết đột ngột khi restart worker, tự xoá thư mục tạm sau khi kết thúc |

### Yêu cầu GPU/CPU và giới hạn vận hành (`VIDEO_PROVIDER=local`)

- **Cài đặt phụ thuộc local**: Mặc định image API/worker giữ nhẹ cho `mock`/`fal`; khi triển khai node GPU chạy `local`, cài thêm gói `pip install '.[local]'` (`torch`, `diffusers`, `transformers`, `accelerate`, `imageio[ffmpeg]`, `Pillow`). Để kiểm thử không cần GPU có thể đặt `LOCAL_BACKEND=stub`.
- **Phần cứng khuyến nghị**:
  - `THUDM/CogVideoX-2b` (`fp16` kèm `enable_model_cpu_offload` + `vae.enable_slicing`): tối thiểu **12–16 GB VRAM** NVIDIA CUDA.
  - `THUDM/CogVideoX-5b-I2V`: khuyến nghị **16–24 GB VRAM**.
  - Chế độ `LOCAL_DEVICE=cpu` chỉ dùng để kiểm tra tích hợp quy mô nhỏ vì thời gian render rất chậm và dễ vượt `LOCAL_INFERENCE_TIMEOUT_SECONDS` (mặc định `540` giây).
- **Giới hạn vận hành**: Giữ `LOCAL_MAX_CONCURRENCY=1` trên mỗi GPU đơn để tránh tranh chấp VRAM gây `provider_oom`; đảm bảo thư mục `LOCAL_WORK_DIR` còn trống tối thiểu `2 GB` cho tệp ảnh đầu vào và MP4 trung gian trước khi chuyển vào MinIO private.
