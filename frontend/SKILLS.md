# Danh mục Skill Frontend — AI Video Studio

## Skill chọn từ `ai/skills-index.txt` (tối đa 8)

frontend-design | Định hình thẩm mỹ dark studio kiểu Kling AI, bảng màu, typography và bố cục phân cấp rõ cho trang tạo video, gallery, credit và admin | .agent/skills/frontend-design/SKILL.md
emil-design-eng | Tinh chỉnh độ nhạy tương tác của component (trạng thái nhấn `scale(0.97)`, popover/dropdown theo `transform-origin`, tooltip, easing dưới 300ms) | .agent/skills/emil-design-eng/SKILL.md
animation-performance | Giữ chuyển động thanh tiến độ SSE, skeleton loading và thẻ video trong gallery mượt ở 60/120fps bằng thuộc tính composite (`transform`, `opacity`), tránh re-render theo từng frame | .agent/skills/animation-performance/SKILL.md
mobile-native | Tối ưu responsive và trải nghiệm chạm trên trình duyệt di động (`100dvh`, `viewport-fit=cover`, chữ input `>= 16px` tránh tự zoom, khoá hover dính bằng `@media (hover: hover) and (pointer: fine)`) | .agent/skills/mobile-native/SKILL.md
ask-sonner | Gắn một `<Toaster />` dark-mode duy nhất ở root layout và hiển thị thông báo lỗi API `{ error: { code, message } }`, trạng thái upload/submit/cancel/retry job | .agent/skills/ask-sonner/SKILL.md
break-ui | Kiểm thử sức chịu đựng bố cục với dữ liệu biên bám sát contract (prompt dài 2000 ký tự, email 320 ký tự, dấu tiếng Việt, số credit lớn, danh sách rỗng hoặc nhiều trang cursor) | .agent/skills/break-ui/SKILL.md
test-driven-development | Viết test đỏ-xanh-refactor trước khi cài đặt các logic cốt lõi dễ sai (so sánh `job.version`, parser SSE frame, chuẩn hoá lỗi API, bảo toàn `Idempotency-Key`, state machine job) | .agent/skills/test-driven-development/SKILL.md
ponytail-review | Rà soát code cuối mỗi giai đoạn về tính đúng đắn, an toàn token/URL ký sẵn, race condition khi SSE/GET song song, thiếu test ở nhánh rủi ro và loại bỏ code dư thừa | .agent/skills/ponytail-review/SKILL.md

## Skill dự án đã tạo bổ sung

video-generation-ui | Dựng màn hình tạo video (Text/Image-to-Video, presigned PUT), gallery phân trang cursor, chi tiết job (cancel/retry/làm mới `output_url`) và đọc SSE theo `job.version` | .agent/skills/video-generation-ui/SKILL.md

## Thiếu

- **Nhận tiến độ SSE chuyên sâu & phục hồi kết nối (`sse-progress`)**: Chưa có skill riêng hướng dẫn chi tiết parser `ReadableStream` cho multi-chunk UTF-8, theo dõi heartbeat `: ping` timeout, chiến lược exponential backoff + jitter kết hợp `Retry-After` (`429`), xử lý hết hạn JWT (`401`) giữa chừng và chuyển đổi sang fallback polling `GET /api/v1/jobs/{job_id}`.
- **Đồng bộ API Contract & MSW (`api-contract`)**: Chưa có skill riêng cho quy trình nối kiểu sinh từ `openapi-typescript` (`src/api/types.ts`) vào fetch wrapper, quản lý vòng đời `Idempotency-Key` khi lỗi mạng, và giả lập MSW (`NEXT_PUBLIC_USE_MOCK=true`) phát stream `text/event-stream` khớp `contracts/realtime.md`.
- **Hiển thị Credit & Quản trị Admin (`credit-system`)**: Chưa có skill riêng cho giao diện hiển thị số dư/lịch sử giao dịch (`reserve`, `refund`, `adjustment`), luồng xử lý lỗi `402 insufficient_credits` khi tạo/retry job, và màn hình Admin (`role = admin`) điều chỉnh credit có `reason` kèm chống bấm đúp bằng `Idempotency-Key`.
