---
description: Sinh lại frontend/src/api/types.ts và đồng bộ API client + MSW khi contracts/ thay đổi
---

# Workflow: Đồng Bộ Hợp Đồng (`sync-contract`)

1. Xem các thay đổi mới trong `contracts/openapi.yaml` và `contracts/realtime.md` (chỉ đọc, tuyệt đối không sửa `contracts/`).
2. Sinh lại kiểu TypeScript vào `frontend/src/api/types.ts` bằng `openapi-typescript`:
   ```powershell
   cd frontend
   npx openapi-typescript ../contracts/openapi.yaml -o src/api/types.ts
   ```
   *(hoặc chạy `npm run generate:api` sau khi `package.json` đã khai báo script).*
3. Cập nhật tầng `frontend/src/api/*.ts`, bộ đọc SSE (`job.snapshot`, `job.version`, mã trạng thái) và MSW handlers trong `frontend/src/mocks/` để khớp 1:1 với kiểu mới sinh.
4. Nếu phát hiện endpoint/field còn thiếu hoặc mâu thuẫn với luồng UI, không tự sửa `contracts/` hay ép kiểu `any`; ghi đề xuất chi tiết vào `frontend/CONTRACT_REQUESTS.md` và báo người dùng.
5. Chạy kiểm tra tại `frontend/` để bảo đảm toàn bộ ứng dụng biên dịch sạch với contract mới:
   ```powershell
   cd frontend
   npm run lint
   npx tsc --noEmit
   ```
