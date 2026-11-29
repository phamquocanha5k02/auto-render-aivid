# Security

- Lưu secret trong `.env` cục bộ hoặc secret manager; commit `.env.example` chỉ với tên biến và giá trị mẫu vô hại. Không log key/token.
- Không đưa `FAL_KEY`, DB/Redis/MinIO credentials, JWT signing key hay provider secret vào frontend, `NEXT_PUBLIC_*`, response API hoặc SSE.
- Validate input bằng Pydantic v2: độ dài prompt, kiểu/kích thước ảnh, ID, enum, phạm vi tham số; kiểm tra quyền sở hữu job ở mọi endpoint.
- Rate limit theo user/IP cho auth, tạo job, upload và polling/SSE; trả `429` nhất quán với contract.
- Upload/download bằng presigned URL ngắn hạn, giới hạn MIME và kích thước; object key do server sinh, bucket private. Không tin MIME do client khai báo.
- Lọc prompt theo policy trước khi enqueue; ghi lý do từ chối an toàn, không ghi prompt nhạy cảm vào log. Không coi lọc prompt là thay thế kiểm soát truy cập.
- Worker kiểm tra lại quyền truy cập object và không đưa URL ký sẵn vào log.
