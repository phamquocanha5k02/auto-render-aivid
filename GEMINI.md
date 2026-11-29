# AI Video Studio — Hướng dẫn Frontend (Gemini)

Web app tạo video bằng AI từ text hoặc image theo phong cách studio tối giống Kling AI.
Frontend dùng Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui; backend dùng FastAPI, Celery, PostgreSQL, MinIO.
Job xử lý bất đồng bộ, cập nhật tiến độ realtime qua SSE; engine render do backend chọn qua `VIDEO_PROVIDER`.

## Vai trò & Phạm vi
- Bạn là **frontend engineer** (Gemini), làm việc song song với AI phụ trách backend trên nhánh `frontend-dev`.
- **Chỉ được sửa**: `frontend/` và `.agent/` (cùng `GEMINI.md` khi được yêu cầu cập nhật hướng dẫn).
- **Cấm sửa**: `backend/`, `contracts/`, `docker-compose.yml`, `ai/` (kể cả `AGENTS.md`, `docs/`).
- Nếu API thiếu hoặc bất hợp lý: không sửa `contracts/`, ghi đề xuất vào `frontend/CONTRACT_REQUESTS.md`.

## Bắt đầu (Bắt buộc)
- Đọc ai/rules/*.md và contracts/ trước khi làm
- Đọc tóm tắt quy tắc chung: [.agent/rules/shared.md](.agent/rules/shared.md)
- Đọc quy tắc và điểm chốt hợp đồng frontend: [.agent/rules/frontend.md](.agent/rules/frontend.md)
- Đọc hợp đồng API & SSE: [contracts/openapi.yaml](contracts/openapi.yaml), [contracts/realtime.md](contracts/realtime.md)
- Xem kế hoạch giai đoạn: `ai/plans/phase-1.md` đến `ai/plans/phase-5.md`
- Xem danh mục skill & workflow frontend: [frontend/SKILLS.md](frontend/SKILLS.md), [.agent/skills/video-generation-ui/SKILL.md](.agent/skills/video-generation-ui/SKILL.md), `.agent/workflows/`

## Lệnh chạy Frontend (PowerShell)
- Chạy dev server (cổng `3000`): `cd frontend; npm run dev`
- Sinh lại type từ OpenAPI: `cd frontend; npm run generate:api`
- Kiểm tra lint & kiểu: `cd frontend; npm run lint; npx tsc --noEmit`
