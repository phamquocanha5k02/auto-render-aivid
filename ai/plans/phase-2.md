# Phase 2 — Realtime và giao diện

Giả định: đường dẫn SSE và shape event lấy từ `contracts/` khi đã có; cần xác nhận cách auth cho EventSource.

## Mục tiêu
User tạo video và xem tiến độ/gallery trên web.

## Việc cần làm
- [ ] Thêm SSE cho tiến độ/trạng thái job, heartbeat, reconnect và snapshot khi kết nối lại.
- [ ] Đồng bộ state worker → DB → SSE; chỉ phát sự kiện cho chủ job.
- [ ] Dựng form text-to-video và image-to-video, validate và trạng thái submit.
- [ ] Dựng gallery theo user, pagination, preview/download qua URL ký sẵn.
- [ ] Xử lý loading, empty, failed, cancelled và mất kết nối SSE.

## Tiêu chí hoàn thành
- [ ] Tiến độ hiện theo thời gian thực; reload hoặc reconnect vẫn thấy trạng thái đúng.
- [ ] Gallery không hiện job của user khác.

## Cách kiểm tra
- [ ] Chạy hai session user, tạo job mock, ngắt/kết nối lại SSE và kiểm tra gallery.
- [ ] Chạy backend checks và frontend lint/typecheck theo `ai/commands/run-checks.md`.
