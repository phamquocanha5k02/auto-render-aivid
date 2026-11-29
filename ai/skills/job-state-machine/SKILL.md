# Skill: job-state-machine

## Khi nào dùng
- Thêm/sửa submit, worker, poll, cancel, retry, SSE hoặc credit lifecycle của job.

## Các bước
1. Đọc `ai/references/db-schema.md`, `ai/references/provider-interface.md` và `contracts/`.
2. Chỉ cho phép `queued → processing|failed|cancelled`, `processing → completed|failed|cancelled`; terminal state không chuyển tiếp.
3. Cập nhật state bằng transaction/conditional update; kiểm tra state hiện tại trước khi ghi output, progress, credit.
4. Phát SSE sau commit; reconnect đọc snapshot DB. Retry phải idempotent.
5. Test race giữa cancel/completion, callback muộn, worker restart và lỗi provider.

## Lỗi thường gặp
- Phát SSE trước DB commit → UI nhận trạng thái chưa đọc được.
- Poll trả progress giảm hoặc trạng thái terminal bị ghi đè.
- Trừ/hoàn credit hai lần khi worker retry.
