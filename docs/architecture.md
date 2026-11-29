# Kiến trúc

Giả định: API cụ thể và event payload sẽ theo `contracts/`; sơ đồ mô tả luồng dự kiến.

```mermaid
flowchart LR
  C[Client: Next.js] -->|auth, tạo/xem/hủy job| A[API: FastAPI]
  C -->|SSE tiến độ| A
  A -->|đọc/ghi state| D[(PostgreSQL)]
  A -->|enqueue job| Q[(Redis queue)]
  Q --> W[Celery worker]
  W -->|submit/poll/cancel| P[VideoProvider: mock / fal / local]
  W -->|ghi state, progress| D
  W -->|input/output private| S[(MinIO storage)]
  A -->|presigned URL| C
  A -->|đọc state sau commit| D
```

- Submit: API validate auth/input, tạo `queued` trong DB, enqueue worker; worker gọi provider và cập nhật `processing` rồi terminal state.
- Input/output: ảnh đầu vào và video đầu ra ở MinIO private; client dùng presigned URL ngắn hạn, không nhận credentials.
- Realtime: SSE đọc state đã commit, gửi snapshot khi kết nối/reconnect và cập nhật tiến độ; DB là nguồn sự thật.
- Cancel: API ghi trạng thái có điều kiện và yêu cầu provider hủy best-effort; callback muộn không ghi đè terminal state.

## Cài pre-commit trên Windows
Trong Git Bash, tại root repository chạy `cp ai/hooks/pre-commit.sh .git/hooks/pre-commit` rồi `chmod +x .git/hooks/pre-commit`. Hook chỉ chạy checks cho `backend/` hoặc `frontend/` có thay đổi đã stage; cần cài `ruff`, `pytest`, Node dependencies trước khi commit code.
