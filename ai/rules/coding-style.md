# Coding style

## Python (`backend/`)
- Dùng type hints cho hàm public, input/output và provider; tránh `Any` nếu có thể định kiểu cụ thể.
- Router chỉ xử lý HTTP, xác thực, schema; service giữ nghiệp vụ; repository giữ truy vấn SQLAlchemy 2.0.
- Dùng Pydantic v2 (`model_validate`, `model_dump`, `ConfigDict`); tách schema API khỏi ORM model.
- Tên module/hàm/biến `snake_case`, class `PascalCase`, hằng `UPPER_SNAKE_CASE`.
- I/O bên ngoài qua dependency/interface để test bằng MockProvider; migration bằng Alembic.

## TypeScript (`frontend/`)
- Bật `strict`; không dùng `any`; dùng type từ `contracts/` khi đã có.
- Component nhỏ theo trách nhiệm: UI, hook lấy dữ liệu, và client API tách riêng; xử lý loading/error/empty state.
- Component file `PascalCase.tsx`; hook `useXxx.ts`; utility `kebab-case.ts`; tên biến/hàm `camelCase`.
- Giữ token/secret ở server; client chỉ nhận dữ liệu cần hiển thị.
