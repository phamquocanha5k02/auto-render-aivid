# Realtime: tiến độ job qua SSE

Giả định: client dùng `fetch` streaming để gửi JWT Bearer trong header; native `EventSource` không hỗ trợ header này. Server không lưu event log để replay: mỗi lần kết nối luôn gửi snapshot từ PostgreSQL. `version` của job tăng sau mỗi commit và là thứ tự chuẩn cho client.

## Endpoint và quyền truy cập

- `GET /api/v1/jobs/{job_id}/events` với `Authorization: Bearer <access_token>` và `Accept: text/event-stream`.
- Chỉ chủ job được mở stream; job không tồn tại hoặc thuộc user khác trả `404` JSON theo [openapi.yaml](openapi.yaml). JWT thiếu/sai/hết hạn trả `401`; vượt giới hạn kết nối trả `429` và `Retry-After`.
- Response thành công: `200`, `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache`; proxy không buffer stream. Không đưa token vào URL.
- Một stream theo dõi một job. Server gửi snapshot ngay khi kết nối, heartbeat tối đa mỗi 15 giây khi không có sự kiện, đóng stream sau terminal event/snapshot.

## Wire format

- Dữ liệu SSE chuẩn UTF-8; mỗi message kết thúc bằng dòng trống. Server gửi `retry: 3000` (ms) khi mở stream.
- Mỗi event có `id: <version>` và `data: {"job": <Job>}` trên một dòng JSON. `Job` dùng đúng schema trong [openapi.yaml](openapi.yaml), gồm `status` và `version`.
- Heartbeat là comment `: ping` kèm dòng trống, không có `event`, `id` hay `data`; client bỏ qua.

| Event | Khi phát | Trạng thái trong `job.status` |
| --- | --- | --- |
| `job.snapshot` | Ngay sau mỗi kết nối/reconnect; dữ liệu DB đã commit | Bất kỳ trong 5 trạng thái |
| `job.progress` | Job bắt đầu xử lý hoặc `progress` tăng | `processing` |
| `job.completed` | Video đã lưu MinIO và DB commit thành công | `completed` |
| `job.failed` | Job thất bại và DB commit | `failed` |
| `job.cancelled` | Huỷ đã commit, kể cả provider không huỷ được ngay | `cancelled` |

Ví dụ (các trường `Job` còn lại lược bớt để minh họa wire format):

```text
retry: 3000

event: job.progress
id: 4
data: {"job":{"id":"8b962601-44dc-47fd-80c3-526bda9ea74a","status":"processing","progress":60,"version":4}}

: ping

```

## Trạng thái và thứ tự

- Chỉ có `queued | processing | completed | failed | cancelled`. Chuyển hợp lệ: `queued → processing/failed/cancelled`; `processing → completed/failed/cancelled`. Ba trạng thái cuối là terminal, không phát cập nhật tiếp.
- `progress` từ 0 đến 100 và không giảm; `completed` luôn 100. Không gán 100 trước khi output đã ở MinIO và DB commit. `failed` có `error_code` an toàn; `completed` có `output_url` và `output_url_expires_at` ngắn hạn.
- Worker chỉ phát sau DB commit. Server thiết lập nhận thay đổi trước khi đọc snapshot và bỏ event có `version` không lớn hơn snapshot; nhờ vậy không mất cập nhật giữa snapshot và subscribe.
- Không phát prompt, provider secret, presigned upload URL hoặc stack trace ngoài các trường `Job` đã định nghĩa trong contract.

## Kết nối lại

1. Client lưu `version` cao nhất đã áp dụng; chỉ áp dụng event có `job.version` lớn hơn. Snapshot cùng version được bỏ qua; snapshot mới hơn thay thế state hiện tại.
2. Nếu mạng đứt khi chưa terminal, kết nối lại với Bearer token còn hạn sau backoff tăng dần có jitter. `Last-Event-ID` có thể được gửi nhưng **không yêu cầu replay**; snapshot mới là nguồn khôi phục.
3. Nếu nhận `401`, làm mới phiên đăng nhập theo cơ chế auth của ứng dụng rồi kết nối lại; nếu không thể, đưa user về đăng nhập. Với `429`, chờ ít nhất `Retry-After`.
4. Nếu nhận terminal event hoặc terminal snapshot, client dừng reconnect và đóng stream. Khi cần làm mới `output_url` đã hết hạn, gọi `GET /api/v1/jobs/{job_id}`.
5. Nếu SSE không khả dụng, client có thể poll `GET /api/v1/jobs/{job_id}`; vẫn dùng `version` để loại response cũ. Mọi trạng thái hiển thị cuối cùng phải khớp DB.
