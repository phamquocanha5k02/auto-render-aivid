import asyncio
import json
import time
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import realtime, worker
from app.config import get_settings
from app.db import Base
from app.models import Job, UploadIntent, User, utc_now
from app.providers.base import ProviderError, VideoRequest
from app.providers.factory import get_provider
from app.providers.local import LocalDiffusersProvider
from app.schemas import ImageJobRequest, TextJobRequest
from app.services.jobs import cancel_job, create_job


class SlotRedis:
    def __init__(self) -> None:
        self.kv: dict[str, str] = {}

    def set(self, key: str, value: str, *, nx: bool = False, ex: int | None = None) -> bool:
        if nx and key in self.kv:
            return False
        self.kv[key] = value
        return True

    def get(self, key: str) -> str | None:
        return self.kv.get(key)

    def delete(self, key: str) -> None:
        self.kv.pop(key, None)

    def publish(self, channel: str, version: str) -> None:
        pass


class LocalTestStorage:
    def __init__(self, images: dict[str, tuple[bytes, str]] | None = None) -> None:
        self.images = images or {}
        self.videos: dict[str, bytes] = {}

    def verify_image(self, key: str, content_type: str, size_bytes: int) -> bool:
        item = self.images.get(key)
        return item is not None and item[1] == content_type and len(item[0]) == size_bytes

    def read_image(self, key: str) -> tuple[bytes, str]:
        return self.images[key]

    def save_video(self, key: str, content: bytes) -> None:
        self.videos[key] = content

    def presign_download(self, key: str):
        return f"http://localhost:9000/studio-private/{key}", utc_now() + timedelta(minutes=15)


@pytest.fixture
def local_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    work_dir = tmp_path / "local-work"
    monkeypatch.setenv("VIDEO_PROVIDER", "local")
    monkeypatch.setenv("LOCAL_BACKEND", "stub")
    monkeypatch.setenv("LOCAL_MAX_CONCURRENCY", "1")
    monkeypatch.setenv("LOCAL_INFERENCE_STEPS", "3")
    monkeypatch.setenv("LOCAL_WORK_DIR", str(work_dir))
    get_settings.cache_clear()
    yield work_dir
    get_settings.cache_clear()


def _wait_until_done(provider: LocalDiffusersProvider, external_id: str, timeout: float = 10.0):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        res = asyncio.run(provider.poll(external_id))
        if res.status == "completed":
            return res
        time.sleep(0.05)
    raise AssertionError(f"Local job {external_id} did not complete within {timeout}s")


def test_local_provider_end_to_end_subprocess_saves_to_minio_and_cleans_temp(
    local_env: Path, monkeypatch: pytest.MonkeyPatch
):
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine, expire_on_commit=False)
    redis = SlotRedis()
    monkeypatch.setattr(worker, "SessionLocal", sessions)
    monkeypatch.setattr(realtime, "redis_client", lambda: redis)
    monkeypatch.setattr(worker.run_job, "apply_async", lambda args, countdown: None)

    png_bytes = b"\x89PNG\r\n\x1a\nABCDEFGH"
    with sessions() as db:
        user = User(email="local@example.com", password_hash="unused", credits_balance=5)
        db.add(user)
        db.commit()
        img_key = f"users/{user.id}/images/{uuid4()}.png"
        db.add(
            UploadIntent(
                object_key=img_key,
                user_id=user.id,
                content_type="image/png",
                size_bytes=len(png_bytes),
            )
        )
        db.commit()
        storage = LocalTestStorage({img_key: (png_bytes, "image/png")})
        job, _ = create_job(
            db,
            user.id,
            ImageJobRequest(
                mode="image_to_video", prompt="Gentle forest breeze", input_image_key=img_key
            ),
            "local-e2e-001",
            storage=storage,
        )

    assert isinstance(get_provider("local"), LocalDiffusersProvider)
    provider = LocalDiffusersProvider(
        storage=storage, redis=redis, work_dir=local_env, stub_options={"stub_step_delay": 0.01}
    )
    monkeypatch.setattr(worker, "Storage", lambda: storage)
    monkeypatch.setattr(worker, "get_provider", lambda name=None: provider)

    deadline = time.monotonic() + 10.0
    while time.monotonic() < deadline:
        worker.run_job(str(job.id))
        with sessions() as db:
            current = db.get(Job, job.id)
            if current.status == "completed":
                break
        time.sleep(0.05)

    with sessions() as db:
        finished = db.get(Job, job.id)
        assert finished.status == "completed"
        assert finished.progress == 100
        expected_key = f"users/{finished.user_id}/videos/{finished.id}.mp4"
        assert finished.output_key == expected_key
        assert len(storage.videos[expected_key]) > 0
    # Temp directory and GPU slot must both be cleaned up after completion
    assert not (local_env / str(job.id)).exists()
    assert redis.kv == {}
    engine.dispose()


def test_local_gpu_concurrency_queues_second_job_until_first_releases_slot(local_env: Path):
    redis = SlotRedis()
    slow = LocalDiffusersProvider(
        redis=redis, work_dir=local_env, stub_options={"stub_step_delay": 0.08}
    )
    sub1 = asyncio.run(slow.submit(VideoRequest(job_id="job-slot-1", prompt="First")))
    sub2 = asyncio.run(slow.submit(VideoRequest(job_id="job-slot-2", prompt="Second")))

    assert redis.get("local:gpu_slot:0") == "job-slot-1"
    queued_poll = asyncio.run(slow.poll(sub2.external_id))
    assert queued_poll.status == "queued"
    assert queued_poll.progress == 2

    res1 = _wait_until_done(slow, sub1.external_id)
    assert res1.output_bytes
    assert redis.get("local:gpu_slot:0") is None

    # Next poll on job-slot-2 acquires the freed GPU slot and runs to completion
    started_poll = asyncio.run(slow.poll(sub2.external_id))
    assert started_poll.status == "processing"
    res2 = _wait_until_done(slow, sub2.external_id)
    assert res2.output_bytes
    assert redis.kv == {}


def test_local_cancel_terminates_subprocess_cleans_up_and_never_writes_output(
    local_env: Path, monkeypatch: pytest.MonkeyPatch
):
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine, expire_on_commit=False)
    redis = SlotRedis()
    storage = LocalTestStorage()
    provider = LocalDiffusersProvider(
        storage=storage, redis=redis, work_dir=local_env, stub_options={"stub_step_delay": 0.5}
    )
    monkeypatch.setattr(worker, "SessionLocal", sessions)
    monkeypatch.setattr(realtime, "redis_client", lambda: redis)
    monkeypatch.setattr(worker, "Storage", lambda: storage)
    monkeypatch.setattr(worker, "get_provider", lambda name=None: provider)
    monkeypatch.setattr(worker.run_job, "apply_async", lambda args, countdown: None)

    with sessions() as db:
        user = User(email="cancel-local@example.com", password_hash="unused", credits_balance=5)
        db.add(user)
        db.commit()
        job, _ = create_job(
            db, user.id, TextJobRequest(mode="text_to_video", prompt="Long render"), "loc-can-01"
        )

    # First worker tick submits and spawns slow subprocess
    worker.run_job(str(job.id))
    assert (local_env / str(job.id)).exists()
    assert redis.get("local:gpu_slot:0") == str(job.id)

    with sessions() as db:
        cancelled = cancel_job(db, user.id, job.id)
        assert cancelled.status == "cancelled"
    assert asyncio.run(provider.cancel(str(job.id))) is True
    assert asyncio.run(provider.cancel(str(job.id))) is False
    assert not (local_env / str(job.id)).exists()
    assert redis.kv == {}

    # Subsequent worker execution cannot overwrite cancelled state or save video
    worker.run_job(str(job.id))
    with sessions() as db:
        final = db.get(Job, job.id)
        assert final.status == "cancelled"
        assert final.output_key is None
        assert db.get(User, user.id).credits_balance == 5
    assert storage.videos == {}
    engine.dispose()


def test_local_oom_crashed_runner_and_invalid_id_fail_cleanly(
    local_env: Path, monkeypatch: pytest.MonkeyPatch
):
    redis = SlotRedis()
    oom_provider = LocalDiffusersProvider(
        redis=redis,
        work_dir=local_env,
        stub_options={"simulate_oom": True, "stub_step_delay": 0.01},
    )
    sub = asyncio.run(oom_provider.submit(VideoRequest(job_id="oom-job-1", prompt="Heavy")))
    deadline = time.monotonic() + 10.0
    caught_code: str | None = None
    while time.monotonic() < deadline:
        try:
            asyncio.run(oom_provider.poll(sub.external_id))
        except ProviderError as exc:
            caught_code = exc.error_code
            break
        time.sleep(0.05)
    assert caught_code == "provider_oom"
    assert not (local_env / "oom-job-1").exists()
    assert redis.kv == {}

    # Simulate worker restart / abrupt crash where PID no longer exists while state=processing
    crash_dir = local_env / "crashed-job-1"
    crash_dir.mkdir(parents=True, exist_ok=True)
    redis.set("local:gpu_slot:0", "crashed-job-1")
    (crash_dir / "state.json").write_text(
        json.dumps(
            {
                "status": "processing",
                "progress": 40,
                "pid": 999_999_999,
                "slot": 0,
                "started_at": time.time(),
            }
        ),
        encoding="utf-8",
    )
    with pytest.raises(ProviderError) as crashed:
        asyncio.run(oom_provider.poll("crashed-job-1"))
    assert crashed.value.error_code == "provider_unavailable"
    assert not crash_dir.exists()
    assert redis.kv == {}

    # Reject unsafe external_id path traversal
    with pytest.raises(ProviderError):
        asyncio.run(oom_provider.poll("../escape"))
