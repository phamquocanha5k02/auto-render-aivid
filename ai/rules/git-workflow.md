# Git workflow

Giả định: người duyệt chịu trách nhiệm merge và quyết định nội dung `contracts/`; `CONTRACT_REQUESTS.md` là file đề xuất, tạo khi phát sinh yêu cầu.

1. ChatGPT làm trên branch `backend-dev`; Gemini làm trên branch `frontend-dev`. Đồng bộ `main` trước mỗi giai đoạn.
2. Commit backend với `backend: ...`, frontend với `frontend: ...`. Commit tài liệu chung theo message được người giao việc yêu cầu.
3. Cuối mỗi giai đoạn: chạy checks liên quan, mở diff để kiểm tra phạm vi, gửi branch cho người duyệt; merge lần lượt vào `main` sau khi được duyệt, rồi cập nhật branch còn lại từ `main`.
4. Nếu cần đổi `contracts/`: ghi vào `CONTRACT_REQUESTS.md` lý do, endpoint/type cũ và mới, ảnh hưởng hai phía, cách migration; chờ người duyệt sửa/chấp thuận contract trước khi triển khai phần phụ thuộc. Không tự sửa `contracts/`.
5. Khi merge conflict, giữ phiên bản `contracts/` đã được duyệt; trao đổi phần API không tương thích trước khi tiếp tục.
