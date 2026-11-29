# Quy tắc dùng chung (Trỏ tới `ai/rules/`)

Đọc trực tiếp các file gốc dưới đây trước khi triển khai:

- [ai/rules/coding-style.md](../../ai/rules/coding-style.md) — Quy ước TypeScript `strict` (không `any`), tách bạch UI/hook/API client, xử lý loading/error/empty và chuẩn đặt tên file/biến.
- [ai/rules/git-workflow.md](../../ai/rules/git-workflow.md) — Quy trình làm việc trên nhánh `frontend-dev`/`backend-dev`, tiền tố commit, chạy checks cuối giai đoạn và đề xuất đổi hợp đồng qua `CONTRACT_REQUESTS.md`.
- [ai/rules/project-structure.md](../../ai/rules/project-structure.md) — Phân định quyền đọc/sửa từng thư mục giữa ChatGPT (backend) và Gemini (frontend), lấy `contracts/` làm nguồn chuẩn duy nhất.
- [ai/rules/security.md](../../ai/rules/security.md) — Quy tắc giữ bí mật key/token ở backend, validate đầu vào, rate limit `429` và dùng presigned URL ngắn hạn trên bucket private.
