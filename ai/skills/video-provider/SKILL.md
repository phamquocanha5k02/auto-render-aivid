# Skill: video-provider

## Khi nào dùng
- Thêm/đổi MockProvider, FalProvider, LocalDiffusersProvider hoặc xử lý lỗi render.

## Các bước
1. Đọc `ai/references/provider-interface.md`, `ai/rules/security.md` và `contracts/`.
2. Implement `submit`, `poll`, `cancel`; map state/lỗi provider sang state chuẩn. Chọn adapter qua `VIDEO_PROVIDER`.
3. Giữ secret ở backend; copy output về MinIO private và lưu `output_key`.
4. Bảo đảm retry/idempotency, timeout và cancel best-effort; không để callback ghi đè terminal state.
5. Test adapter bằng fake response, rồi chạy backend checks.

## Lỗi thường gặp
- Giữ trạng thái mock trong RAM riêng từng process → worker/API thấy khác nhau.
- Lưu URL provider tạm làm output lâu dài → link hết hạn.
- Retry submit tạo hai render hoặc callback muộn hoàn thành job đã hủy.
