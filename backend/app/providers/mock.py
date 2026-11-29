from pathlib import Path

from app.providers.base import PollResult, Submission, VideoRequest


class MockProvider:
    """Deterministic fixture; no process-local state between API and worker."""

    def __init__(self, fixture: Path | None = None) -> None:
        self.fixture = fixture or Path(__file__).with_name("mock.mp4")

    async def submit(self, request: VideoRequest) -> Submission:
        return Submission(external_id=request.job_id)

    async def poll(self, external_id: str) -> PollResult:
        return PollResult(status="completed", progress=100, output_bytes=self.fixture.read_bytes())

    async def cancel(self, external_id: str) -> bool:
        return True
