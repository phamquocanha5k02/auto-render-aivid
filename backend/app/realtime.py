import json
import logging
import time
from collections.abc import Iterator
from uuid import UUID

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Job
from app.rate_limit import redis_client
from app.services.jobs import public_job

logger = logging.getLogger(__name__)
TERMINAL = {"completed", "failed", "cancelled"}
HEARTBEAT_SECONDS = 15


def channel_for(job_id: UUID) -> str:
    return f"jobs:{job_id}:events"


def publish_change(job_id: UUID, version: int) -> None:
    """Wake subscribers after the job transaction has committed."""
    try:
        redis_client().publish(channel_for(job_id), str(version))
    except Exception:
        # A missed wakeup is recovered by the next DB check or client reconnect.
        logger.exception("Could not publish job change for %s", job_id)


def _read_job(job_id: UUID, user_id: UUID) -> Job | None:
    with SessionLocal() as db:
        return db.scalar(select(Job).where(Job.id == job_id, Job.user_id == user_id))


def _event(name: str, job: Job) -> str:
    payload = json.dumps({"job": public_job(job).model_dump(mode="json")}, separators=(",", ":"))
    return f"event: {name}\nid: {job.version}\ndata: {payload}\n\n"


def stream_job_events(job_id: UUID, user_id: UUID) -> Iterator[str]:
    pubsub = redis_client().pubsub(ignore_subscribe_messages=True)
    try:
        # Subscribe first: a commit between this point and the snapshot is in the DB
        # snapshot, and its queued notification is ignored by version.
        pubsub.subscribe(channel_for(job_id))
        yield "retry: 3000\n\n"
        job = _read_job(job_id, user_id)
        if job is None:
            return
        yield _event("job.snapshot", job)
        seen_version = job.version
        seen_status = job.status
        seen_progress = job.progress
        if seen_status in TERMINAL:
            return

        last_send = time.monotonic()
        while True:
            # Redis is a low-latency wakeup, while PostgreSQL remains authoritative.
            # Checking the DB at least once per heartbeat also recovers a lost publish.
            pubsub.get_message(timeout=1.0)
            job = _read_job(job_id, user_id)
            if job is not None and job.version > seen_version:
                name = None
                if job.status == "processing" and (
                    seen_status != "processing" or job.progress > seen_progress
                ):
                    name = "job.progress"
                elif job.status in TERMINAL and job.status != seen_status:
                    name = f"job.{job.status}"
                seen_version = job.version
                seen_status = job.status
                seen_progress = job.progress
                if name is not None:
                    yield _event(name, job)
                    last_send = time.monotonic()
                if seen_status in TERMINAL:
                    return
            if time.monotonic() - last_send >= HEARTBEAT_SECONDS:
                yield ": ping\n\n"
                last_send = time.monotonic()
    finally:
        pubsub.close()
