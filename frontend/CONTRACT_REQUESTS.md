# Đề xuất Bổ sung Hợp đồng API (`CONTRACT_REQUESTS.md`)

Tài liệu này ghi nhận các điểm mà yêu cầu giao diện cần thêm dữ liệu so với `contracts/openapi.yaml` hiện tại. Frontend tuyệt đối **không tự thêm field ngoài hợp đồng** cho tới khi người duyệt cập nhật `contracts/`.

---

## CR-001: Chính sách/mức phí Credit mỗi Job để hiển thị ước tính trước khi tạo

- **Lý do**: Yêu cầu Giai đoạn 2 của giao diện tạo video cần hiển thị *"ước tính credit"* trước khi người dùng bấm tạo job. Hiện `contracts/openapi.yaml` ghi ở phần mô tả chung *"Mức credit mỗi job do cấu hình/chính sách backend quyết định"*, nhưng chưa có endpoint hoặc trường dữ liệu nào trả con số này cho client.
- **Hiện trạng trong `contracts/openapi.yaml`**:
  - `GET /api/v1/credits/balance` chỉ trả `{ "balance": integer }`.
- **Đề xuất (ít xâm lấn nhất, giữ tương thích ngược)**:
  - Mở rộng `CreditBalance` (hoặc thêm endpoint `GET /api/v1/credits/policy` trả `{ "text_to_video_cost": integer, "image_to_video_cost": integer }`):
    ```yaml
    CreditPolicy:
      type: object
      additionalProperties: false
      required: [text_to_video_cost, image_to_video_cost]
      properties:
        text_to_video_cost: { type: integer, minimum: 0 }
        image_to_video_cost: { type: integer, minimum: 0 }
    ```
- **Ảnh hưởng hai phía**:
  - Backend: trả hằng cấu hình hiện đang dùng khi reserve credit trong service tạo job.
  - Frontend: hiển thị chính xác số credit dự kiến sẽ tạm giữ và cảnh báo sớm nếu `balance < cost` trước khi gọi `POST /api/v1/jobs`.
- **Hướng xử lý tạm thời ở Frontend khi chờ duyệt**:
  - Không gửi thêm bất kỳ trường nào lên `POST /api/v1/jobs`; hiển thị số dư hiện tại từ `GET /api/v1/credits/balance` kèm ghi chú mức credit tính theo chính sách máy chủ và xử lý đầy đủ mã lỗi `402 insufficient_credits`.

---

## CR-002: Tham số tuỳ chọn khi tạo video (tỷ lệ khung hình, thời lượng)

- **Lý do**: Yêu cầu Giai đoạn 2 đề cập *"tuỳ chọn"* trên form tạo video (ví dụ `aspect_ratio`, `duration_seconds` giống Kling AI).
- **Hiện trạng trong `contracts/openapi.yaml`**:
  - `TextJobRequest` (`required: [mode, prompt]`, `additionalProperties: false`) và `ImageJobRequest` (`required: [mode, prompt, input_image_key]`, `additionalProperties: false`) sẽ từ chối (`422`) nếu frontend gửi thêm trường ngoài hợp đồng.
- **Đề xuất (nếu sản phẩm muốn mở ở v1.1)**:
  - Thêm các trường optional có giá trị mặc định vào `TextJobRequest`, `ImageJobRequest` và phản ánh lại trong `Job`:
    - `aspect_ratio`: `enum: ["16:9", "9:16", "1:1"]` (mặc định `"16:9"`)
    - `duration_seconds`: `enum: [5, 10]` (mặc định `5`)
- **Hướng xử lý tạm thời ở Frontend khi chờ duyệt**:
  - Chỉ gửi đúng `{ mode, prompt }` hoặc `{ mode, prompt, input_image_key }` khớp 100% schema `CreateJobRequest` hiện hành.
