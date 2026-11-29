# Skill cho backend AI Video Studio

Đường dẫn tính từ thư mục gốc dự án. Chọn 7 skill trong `.agent/skills/` và skill `video-provider` của dự án được đính kèm.

| Skill | Khi nào dùng cho dự án này | Đường dẫn |
| --- | --- | --- |
| video-provider | Thêm hoặc sửa MockProvider, FalProvider, LocalDiffusersProvider; xử lý submit/poll/cancel và output MinIO. | `ai/skills/video-provider/SKILL.md` |
| lean-build | Làm một lát cắt API → service → worker → storage, giữ đúng phạm vi và tiêu chí hoàn thành. | `.agent/skills/lean-build/SKILL.md` |
| migration | Đổi schema PostgreSQL/Alembic hoặc API/config cần tương thích và rollback. | `.agent/skills/migration/SKILL.md` |
| test-driven-development | Viết logic auth, job, credit hoặc provider; bắt đầu từ test hành vi rồi triển khai. | `.agent/skills/test-driven-development/SKILL.md` |
| systematic-debugging | Điều tra job kẹt queue, SSE lệch trạng thái, lỗi Celery/Redis/MinIO hoặc test thất bại. | `.agent/skills/systematic-debugging/SKILL.md` |
| requesting-code-review | Rà soát tính đúng đắn và rủi ro của tính năng backend lớn trước khi merge. | `.agent/skills/requesting-code-review/SKILL.md` |
| verification-before-completion | Xác nhận bằng lệnh kiểm tra mới chạy trước khi báo hoàn thành, commit hoặc merge. | `.agent/skills/verification-before-completion/SKILL.md` |
| using-git-worktrees | Cách ly công việc `backend-dev` khi ChatGPT và Gemini cùng làm việc trên repository. | `.agent/skills/using-git-worktrees/SKILL.md` |

## Thiếu

- Skill chuyên biệt cho thiết kế FastAPI/Pydantic v2 API và versioning contract.
- Skill chuyên biệt cho JWT, phân quyền theo user, rate limit và presigned URL MinIO.
- Skill chuyên biệt cho Celery/Redis: retry idempotent, recovery job và SSE realtime.
- Skill chuyên biệt cho credit ledger: reserve, settle/refund và chống trừ/hoàn hai lần khi chạy đồng thời.
