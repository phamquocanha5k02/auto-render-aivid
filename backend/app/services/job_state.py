from typing import Literal

JobStatus = Literal["queued", "processing", "completed", "failed", "cancelled"]

ALLOWED: dict[JobStatus, set[JobStatus]] = {
    "queued": {"processing", "failed", "cancelled"},
    "processing": {"processing", "completed", "failed", "cancelled"},
    "completed": set(),
    "failed": set(),
    "cancelled": set(),
}


def next_state(current: JobStatus, target: JobStatus, old_progress: int, progress: int) -> int:
    if target not in ALLOWED[current]:
        raise ValueError("invalid job transition")
    if not 0 <= old_progress <= progress <= 100:
        raise ValueError("progress must be monotonic")
    if target == "completed":
        return 100
    if progress == 100:
        raise ValueError("only completed jobs can reach 100")
    return progress
