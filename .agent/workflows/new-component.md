---
description: Tạo component UI mới trong frontend/ theo đúng coding style và contracts/
---

# Workflow: Tạo Component Mới (`new-component`)

1. Đọc `.agent/rules/frontend.md`, `ai/rules/coding-style.md` và đối chiếu kiểu dữ liệu trong `frontend/src/api/types.ts` (sinh từ `contracts/openapi.yaml`). Không tự bịa thêm field ngoài hợp đồng.
2. Nêu rõ skill đang áp dụng (ví dụ `.agent/skills/video-generation-ui/SKILL.md`, `frontend-design`, `emil-design-eng`, `mobile-native`).
3. Tách rõ trách nhiệm theo quy ước đặt tên:
   - UI trình bày: `frontend/src/components/.../PascalCase.tsx` (xử lý đủ trạng thái `loading`, `error`, `empty`).
   - Hook dữ liệu/trạng thái: `frontend/src/hooks/useXxx.ts` (nếu có dữ liệu realtime/GET, chỉ cập nhật khi `job.version` lớn hơn).
   - Client API / helper: `frontend/src/api/kebab-case.ts` hoặc `frontend/src/lib/kebab-case.ts`.
4. Bảo đảm TypeScript `strict` (không `any`), hỗ trợ bàn phím (`focus-visible`, `aria-*`, `label`), dark theme đồng nhất và responsive trên màn hình nhỏ (`100dvh`, vùng chạm tối thiểu, chữ input `>= 16px` trên mobile).
5. Kiểm tra với dữ liệu biên (prompt dài tới 2000 ký tự, email dài, danh sách rỗng, lỗi `{ error: { code, message } }`) và cập nhật MSW handler tương ứng nếu `NEXT_PUBLIC_USE_MOCK=true`.
6. Chạy kiểm tra tại `frontend/`:
   ```powershell
   cd frontend
   npm run lint
   npx tsc --noEmit
   ```
7. Xác nhận `git status --short` chỉ chạm `frontend/` trước khi báo kết quả.
