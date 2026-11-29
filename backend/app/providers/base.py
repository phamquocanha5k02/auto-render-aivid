from dataclasses import dataclass
from typing import Literal, Protocol

ProviderStatus = Literal["queued", "processing", "completed", "failed", "cancelled"]
SAFE_ERROR_CODES = frozenset(
    {
        "provider_unavailable",
        "provider_timeout",
        "provider_oom",
        "generation_rejected",
        "generation_failed",
    }
)


class ProviderError(Exception):
    def __init__(self, error_code: str = "provider_unavailable") -> None:
        self.error_code = (
            error_code if error_code in SAFE_ERROR_CODES else "provider_unavailable"
        )
        super().__init__(self.error_code)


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
    progress: int
    output_bytes: bytes | None = None
    error_code: str | None = None


class VideoProvider(Protocol):
    async def submit(self, request: VideoRequest) -> Submission: ...
    async def poll(self, external_id: str) -> PollResult: ...
    async def cancel(self, external_id: str) -> bool: ...
