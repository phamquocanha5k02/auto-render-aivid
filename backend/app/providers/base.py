from dataclasses import dataclass
from typing import Protocol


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
    status: str
    progress: int
    output_bytes: bytes | None = None
    error_code: str | None = None


class VideoProvider(Protocol):
    async def submit(self, request: VideoRequest) -> Submission: ...
    async def poll(self, external_id: str) -> PollResult: ...
    async def cancel(self, external_id: str) -> bool: ...
