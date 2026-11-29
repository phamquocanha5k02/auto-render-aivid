# DB schema đề xuất

Giả định: PostgreSQL; ID UUID, thời gian `timestamptz` UTC, credit là số nguyên; giá/quota và tên trường API chưa được chốt trong `contracts/`. Không dùng bảng này để tự thay đổi contract.

## `users`

| Cột | Kiểu | Ràng buộc |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `email` | `varchar(320)` | NOT NULL, unique, chuẩn hóa lowercase |
| `password_hash` | `text` | NOT NULL; không lưu password thô |
| `role` | `varchar(20)` | NOT NULL, `user` hoặc `admin` |
| `credits_balance` | `bigint` | NOT NULL, DEFAULT 0, CHECK >= 0 |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL |

Index: unique `users(email)`; index `users(created_at)` cho admin list.

## `jobs`

| Cột | Kiểu | Ràng buộc |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `user_id` | `uuid` | NOT NULL, FK → `users(id)` |
| `mode` | `varchar(20)` | NOT NULL, `text_to_video` hoặc `image_to_video` |
| `prompt` | `text` | NOT NULL, giới hạn độ dài ở schema API |
| `input_image_key` | `text` | NULL cho text-to-video, NOT NULL cho image-to-video |
| `status` | `varchar(20)` | NOT NULL, CHECK thuộc 5 state chuẩn |
| `progress` | `smallint` | NOT NULL, DEFAULT 0, CHECK 0..100 |
| `provider` | `varchar(20)` | NOT NULL, `mock`, `fal`, `local` |
| `provider_job_id` | `text` | NULL đến khi submit xong |
| `output_key` | `text` | NULL đến khi output ở MinIO |
| `error_code` | `varchar(100)` | NULL; không lưu secret/stack trace |
| `created_at`, `updated_at` | `timestamptz` | NOT NULL |
| `started_at`, `finished_at` | `timestamptz` | NULL |

Index: `jobs(user_id, created_at DESC)` cho gallery; `jobs(status, created_at)` cho worker/recovery; unique `(provider, provider_job_id)` khi `provider_job_id IS NOT NULL`.

## `credit_transactions`

| Cột | Kiểu | Ràng buộc |
| --- | --- | --- |
| `id` | `uuid` | PK |
| `user_id` | `uuid` | NOT NULL, FK → `users(id)` |
| `job_id` | `uuid` | NULL cho admin adjustment, FK → `jobs(id)` |
| `kind` | `varchar(20)` | NOT NULL, `reserve`, `refund`, `adjustment` |
| `amount` | `bigint` | NOT NULL, khác 0; debit âm, credit dương |
| `idempotency_key` | `varchar(160)` | NOT NULL, unique |
| `balance_after` | `bigint` | NOT NULL, CHECK >= 0 |
| `actor_user_id` | `uuid` | NULL hoặc FK → `users(id)` cho admin adjustment |
| `created_at` | `timestamptz` | NOT NULL |

Index: `credit_transactions(user_id, created_at DESC)`; `credit_transactions(job_id, kind)`; unique `idempotency_key`. Ghi transaction cùng lúc cập nhật balance dưới row lock.
