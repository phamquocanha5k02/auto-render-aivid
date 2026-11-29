# Phase 3 — Credit và quản trị

Giả định: mức giá, quota, cách hoàn credit và role admin cần người duyệt quyết định trước khi triển khai; lưu vào contract/chính sách khi được duyệt.

## Mục tiêu
Giới hạn sử dụng và quản lý credit có audit trail.

## Việc cần làm
- [ ] Thêm credit_transactions, migration, số dư/quota và chính sách giá đã duyệt.
- [ ] Reserve credit khi submit bằng transaction có khóa; hoàn/settle idempotent khi job kết thúc.
- [ ] Rate limit và giới hạn job đồng thời theo user; trả lỗi nhất quán với contract.
- [ ] Tạo API/UI xem số dư và lịch sử giao dịch.
- [ ] Tạo admin auth và màn hình quản lý user, job, điều chỉnh credit có audit.
- [ ] Test submit đồng thời, retry worker, cancel/fail và phân quyền admin.

## Tiêu chí hoàn thành
- [ ] Không thể chi vượt số dư; retry không trừ/hoàn credit hai lần.
- [ ] User thường không truy cập được admin hoặc dữ liệu user khác.

## Cách kiểm tra
- [ ] Chạy test cạnh tranh transaction và quyền truy cập; thử các ngưỡng quota/rate limit.
- [ ] Chạy backend và frontend checks.
