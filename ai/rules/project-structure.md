# Cấu trúc dự án

Giả định: `docker-compose.yml`, `.env.example` và `CONTRACT_REQUESTS.md` sẽ được tạo khi giai đoạn tương ứng bắt đầu; hiện chưa có nội dung trong `contracts/`.

| Đường dẫn | Vai trò | ChatGPT | Gemini |
| --- | --- | --- | --- |
| `backend/` | FastAPI, DB, Celery, provider | Sửa | Chỉ đọc |
| `frontend/` | Next.js, UI, SSE client | Chỉ đọc | Sửa |
| `contracts/` | API/schema dùng chung | Chỉ đọc | Chỉ đọc |
| `docker-compose.yml`, `.env.example` | Hạ tầng dev, cấu hình mẫu | Sửa | Chỉ đọc |
| `AGENTS.md`, `ai/`, `docs/` | Hướng dẫn và tài liệu chung | Sửa khi được giao | Chỉ đọc, đề xuất thay đổi |
| `GEMINI.md`, `.agent/` | Hướng dẫn riêng của Gemini | Không sửa | Theo hướng dẫn của Gemini |

- Không dùng tài liệu tham chiếu thay thế `contracts/`; nếu khác nhau, ghi yêu cầu thay đổi contract theo `ai/rules/git-workflow.md`.
