---
description: Chạy kiểm tra phạm vi file, ESLint và TypeScript cho frontend/
---

# Workflow: Chạy Kiểm Tra (`run-checks`)

1. Tại thư mục gốc repo, kiểm tra danh sách file thay đổi:
   ```powershell
   git status --short
   git diff --name-only
   git diff --cached --name-only
   ```
2. Xác nhận không có bất kỳ thay đổi nào nằm trong thư mục cấm sửa (`backend/`, `contracts/`, `docker-compose.yml`, `ai/`, `AGENTS.md`, `docs/`).
3. Nếu có thay đổi trong `frontend/`, chuyển vào `frontend/` và chạy đầy đủ kiểm tra tĩnh:
   ```powershell
   cd frontend
   npm run lint
   npx tsc --noEmit
   ```
4. Nếu dự án đã cấu hình test runner trong `frontend/package.json`, chạy thêm bộ test liên quan (`npm test`).
5. Báo cáo trạng thái pass/fail kèm đầu ra thực tế của từng lệnh; nếu fail, chỉ ra lỗi đầu tiên cần sửa.
