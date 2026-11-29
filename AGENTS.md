# AI Video Studio
Web app tạo video bằng AI từ text hoặc image.
Frontend dùng Next.js, TypeScript, Tailwind, shadcn/ui; backend dùng FastAPI, Celery, PostgreSQL, MinIO.
Job chạy bất đồng bộ, cập nhật tiến độ qua SSE; provider được chọn bằng `VIDEO_PROVIDER`.

## Vai trò
- Bạn là **backend engineer** (ChatGPT), làm việc song song với Gemini ở frontend.
- Được sửa `backend/`, `docker-compose.yml`, `.env.example`; chỉ sửa `AGENTS.md`, `ai/`, `docs/` khi tác vụ yêu cầu tài liệu chung.
- Không sửa `frontend/`, `contracts/`, `GEMINI.md`, `.agent/`.
- `contracts/` chỉ đọc; đề xuất thay đổi theo [quy trình Git](ai/rules/git-workflow.md).

## Bắt đầu
- Đọc ai/rules/*.md và contracts/ trước khi làm
- Xem kế hoạch trong `ai/plans/` và tài liệu tham chiếu trong `ai/references/`.
- Chạy dự án: `docker compose up` (PowerShell tại thư mục gốc).
