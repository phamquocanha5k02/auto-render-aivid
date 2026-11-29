# VideoProvider

Giả định: tên class/field dưới đây là đề xuất nội bộ backend; `contracts/` quyết định API công khai. `cancel()` là best-effort vì provider có thể đã hoàn thành.

```python
from dataclasses import dataclass
from typing import Literal, Protocol

ProviderStatus = Literal["queued", "processing", "completed", "failed", "cancelled"]

@dataclass(frozen=True)
class VideoRequest:
    job_id: str
    prompt: str
    input_image_key: str | None = None

@dataclass(frozen=True)
class Submission:
    external_id: str

@dataclass(frozen=True)
class PollResult:
    status: ProviderStatus
    progress: int  # 0..100
    output_url: str | None = None  # Tạm thời; worker copy về MinIO.
    error_code: str | None = None

class VideoProvider(Protocol):
    async def submit(self, request: VideoRequest) -> Submission: ...
    async def poll(self, external_id: str) -> PollResult: ...
    async def cancel(self, external_id: str) -> bool: ...
```

Ví dụ MockProvider tối giản; production mock cần state dùng chung cho worker và API (không giữ state trong RAM của từng process):

```python
class MockProvider:
    def __init__(self, state: dict[str, PollResult], fixture_url: str) -> None:
        self.state = state
        self.fixture_url = fixture_url

    async def submit(self, request: VideoRequest) -> Submission:
        self.state[request.job_id] = PollResult("queued", 0)
        return Submission(external_id=request.job_id)

    async def poll(self, external_id: str) -> PollResult:
        current = self.state[external_id]
        if current.status == "queued":
            current = PollResult("processing", 50)
        elif current.status == "processing":
            current = PollResult("completed", 100, output_url=self.fixture_url)
        self.state[external_id] = current
        return current

    async def cancel(self, external_id: str) -> bool:
        current = self.state[external_id]
        if current.status in ("completed", "failed", "cancelled"):
            return False
        self.state[external_id] = PollResult("cancelled", current.progress)
        return True
```

- Factory đọc `VIDEO_PROVIDER=mock|fal|local`; service chỉ phụ thuộc `VideoProvider`.
- `fixture_url` trỏ tới video fixture mà worker đọc được; worker vẫn copy artifact về MinIO trước khi đánh dấu job `completed`.
- Chuẩn hóa lỗi provider ở adapter; worker kiểm tra lại trạng thái DB trước khi ghi kết quả.
