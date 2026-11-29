# Prompt mẫu: endpoint mới

> Thêm endpoint `[METHOD] [PATH]` cho `[use case]`. Đọc `ai/rules/*.md` và `contracts/` trước. 1) Xác nhận request/response/error trong contract; nếu thiếu, ghi `CONTRACT_REQUESTS.md` và dừng phần phụ thuộc. 2) Viết schema Pydantic v2, router mỏng, service nghiệp vụ, repository truy vấn. 3) Thêm auth/ownership, validation, migration nếu cần. 4) Test success, lỗi, phân quyền. 5) Chạy `ruff check backend` và `pytest backend`; báo file đổi và kết quả.
