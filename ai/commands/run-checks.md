# Prompt mẫu: chạy checks

> Kiểm tra thay đổi hiện tại. 1) Xem `git diff --name-only` và `git diff --cached --name-only`. 2) Nếu đổi `backend/`, chạy `ruff check backend` và `pytest backend` tại root. 3) Nếu đổi `frontend/`, chạy `npm run lint` và `npx tsc --noEmit` trong `frontend/`. 4) Nếu đổi `docker-compose.yml`, chạy `docker compose config`. 5) Báo pass/fail, lệnh đã chạy, lỗi đầu tiên cần sửa; không sửa thư mục ngoài phạm vi được giao.
