import asyncio
import json
from datetime import timedelta
from uuid import uuid4

import httpx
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
from app.providers.fal import FalProvider
from app.schemas import ImageJobRequest, TextJobRequest
from app.services.jobs import create_job, public_job


class MemoryStorage:
    def __init__(self, images: dict[str, tuple[bytes, str]] | None = None) -> None:
        self.images = images or {}
        self.videos: dict[str, bytes] = {}

    def verify_image(self, key: str, content_type: str, size_bytes: int) -> bool:
        item = self.images.get(key)
        return item is not None and item[1] == content_type and len(item[0]) == size_bytes

    def read_image(self, key: str) -> tuple[bytes, str]:
        if key not in self.images:
            raise ValueError("input image unavailable")
        return self.images[key]

    def save_video(self, key: str, content: bytes) -> None:
        self.videos[key] = content

    def presign_download(self, key: str):
        return f"http://localhost:9000/studio-private/{key}?sig=minio", utc_now() + timedelta(
            minutes=15
        )


@pytest.fixture
def fal_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("VIDEO_PROVIDER", "fal")
    monkeypatch.setenv("FAL_KEY", "fal-super-secret-key-999")
    monkeypatch.setenv("FAL_T2V_MODEL", "fal-ai/wan/v2.1/t2v")
    monkeypatch.setenv("FAL_I2V_MODEL", "fal-ai/wan-i2v")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_fal_provider_t2v_and_i2v_queue_to_minio_without_secret_leak(fal_env, monkeypatch):
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(worker, "SessionLocal", sessions)
    class SilentRedis:
        def publish(self, channel: str, version: str) -> None:
            pass

    monkeypatch.setattr(realtime, "redis_client", lambda: SilentRedis())
    scheduled: list[tuple[list[str], int]] = []
    monkeypatch.setattr(
        worker.run_job,
        "apply_async",
        lambda args, countdown: scheduled.append((args, countdown)),
    )

    png_bytes = b"\x89PNG\r\n\x1a\n12345678"
    seen_requests: list[tuple[str, str, dict[str, str], bytes]] = []
    poll_step = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal poll_step
        seen_requests.append(
            (request.method, str(request.url), dict(request.headers), request.content)
        )
        url = str(request.url)
        if request.method == "POST" and url == "https://queue.fal.run/fal-ai/wan-i2v":
            assert request.headers["authorization"] == "Key fal-super-secret-key-999"
            assert request.headers.get("x-idempotency-key")
            body = json.loads(request.content.decode())
            assert body["prompt"] == "Animate ocean waves"
            assert body["image_url"].startswith("data:image/png;base64,")
            return httpx.Response(200, json={"request_id": "req-i2v-123"})
        if url == "https://queue.fal.run/fal-ai/wan-i2v/requests/req-i2v-123/status":
            poll_step += 1
            if poll_step == 1:
                return httpx.Response(200, json={"status": "IN_QUEUE"})
            if poll_step == 2:
                return httpx.Response(200, json={"status": "IN_PROGRESS", "progress": 0.65})
            return httpx.Response(200, json={"status": "COMPLETED"})
        if url == "https://queue.fal.run/fal-ai/wan-i2v/requests/req-i2v-123":
            return httpx.Response(
                200,
                json={"video": {"url": "https://cdn.fal.media/tmp/out-123.mp4"}},
            )
        if url == "https://cdn.fal.media/tmp/out-123.mp4":
            # Must NEVER forward FAL_KEY Authorization header to CDN host
            assert "authorization" not in request.headers
            return httpx.Response(200, content=b"mp4-binary-payload")
        return httpx.Response(404, json={"detail": "unexpected url"})

    transport = httpx.MockTransport(handler)
    with sessions() as db:
        user = User(email="fal@example.com", password_hash="unused", credits_balance=5)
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
        storage = MemoryStorage({img_key: (png_bytes, "image/png")})
        job, _ = create_job(
            db,
            user.id,
            ImageJobRequest(
                mode="image_to_video", prompt="Animate ocean waves", input_image_key=img_key
            ),
            "fal-i2v-key-001",
            storage=storage,
        )

    provider = FalProvider(storage=storage, transport=transport, retry_delays=())
    monkeypatch.setattr(worker, "Storage", lambda: storage)
    monkeypatch.setattr(worker, "get_provider", lambda name=None: provider)

    # Poll 1: IN_QUEUE -> progress advances to 5, re-enqueued
    worker.run_job(str(job.id))
    with sessions() as db:
        first = db.get(Job, job.id)
        assert first.status == "processing"
        assert first.progress == 5
        assert first.provider_job_id == "fal-ai/wan-i2v::req-i2v-123"
    assert len(scheduled) == 1

    # Poll 2: IN_PROGRESS -> progress advances to 65, re-enqueued
    worker.run_job(str(job.id))
    with sessions() as db:
        second = db.get(Job, job.id)
        assert second.status == "processing"
        assert second.progress == 65
    assert len(scheduled) == 2

    # Poll 3: COMPLETED -> video downloaded to MinIO private, status completed (100)
    worker.run_job(str(job.id))
    with sessions() as db:
        done = db.get(Job, job.id)
        assert done.status == "completed"
        assert done.progress == 100
        expected_key = f"users/{done.user_id}/videos/{done.id}.mp4"
        assert done.output_key == expected_key
        assert storage.videos[expected_key] == b"mp4-binary-payload"
        serialized = json.dumps(public_job(done, storage=storage).model_dump(mode="json"))
        assert "fal-super-secret-key-999" not in serialized
        assert "cdn.fal.media" not in serialized
        assert "localhost:9000/studio-private" in serialized
    engine.dispose()


def test_fal_nested_model_path_and_transient_retry(fal_env):
    calls = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        url = str(request.url)
        if request.method == "POST" and url == "https://queue.fal.run/fal-ai/wan/v2.1/t2v":
            if calls == 1:
                return httpx.Response(503, json={"detail": "busy"})
            return httpx.Response(200, json={"request_id": "nested-req-1"})
        # Multi-segment model uses owner/app base path for status & cancel
        if url == "https://queue.fal.run/fal-ai/wan/requests/nested-req-1/status":
            return httpx.Response(200, json={"status": "IN_PROGRESS", "progress": 40})
        if (
            request.method == "PUT"
            and url == "https://queue.fal.run/fal-ai/wan/requests/nested-req-1/cancel"
        ):
            return httpx.Response(202, json={"status": "CANCELLATION_REQUESTED"})
        return httpx.Response(404)

    provider = FalProvider(transport=httpx.MockTransport(handler), retry_delays=(0.0,))
    assert isinstance(get_provider("fal"), FalProvider)
    sub = asyncio.run(provider.submit(VideoRequest(job_id="job-1", prompt="Sunrise")))
    assert sub.external_id == "fal-ai/wan/v2.1/t2v::nested-req-1"
    polled = asyncio.run(provider.poll(sub.external_id))
    assert polled.status == "processing"
    assert polled.progress == 40
    assert asyncio.run(provider.cancel(sub.external_id)) is True


def test_fal_error_mapping_and_secret_safety(fal_env, monkeypatch):
    # 1. Missing FAL_KEY fails safely
    monkeypatch.setenv("FAL_KEY", "")
    get_settings.cache_clear()
    missing = FalProvider(retry_delays=())
    with pytest.raises(ProviderError) as no_key:
        asyncio.run(missing.submit(VideoRequest(job_id="j1", prompt="Test")))
    assert no_key.value.error_code == "provider_unavailable"
    assert asyncio.run(missing.cancel("fal-ai/wan-t2v::req-1")) is False

    monkeypatch.setenv("FAL_KEY", "fal-super-secret-key-999")
    monkeypatch.setenv("FAL_MAX_VIDEO_BYTES", "10")
    get_settings.cache_clear()

    # 2. 422 maps to generation_rejected
    reject_provider = FalProvider(
        transport=httpx.MockTransport(
            lambda req: httpx.Response(422, json={"detail": "bad input fal-super-secret-key-999"})
        ),
        retry_delays=(),
    )
    with pytest.raises(ProviderError) as rejected:
        asyncio.run(reject_provider.submit(VideoRequest(job_id="j2", prompt="Test")))
    assert rejected.value.error_code == "generation_rejected"
    assert "fal-super-secret-key-999" not in str(rejected.value)

    # 3. Timeout maps to provider_timeout
    def raise_timeout(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    timeout_provider = FalProvider(transport=httpx.MockTransport(raise_timeout), retry_delays=())
    with pytest.raises(ProviderError) as timed_out:
        asyncio.run(timeout_provider.poll("fal-ai/wan-t2v::req-2"))
    assert timed_out.value.error_code == "provider_timeout"

    # 4. Oversized video rejected safely
    def oversize_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if url.endswith("/status"):
            return httpx.Response(200, json={"status": "COMPLETED"})
        if url.endswith("/requests/req-big"):
            return httpx.Response(200, json={"video": {"url": "https://cdn.fal.media/big.mp4"}})
        return httpx.Response(200, content=b"0123456789ABCDEF")

    big_provider = FalProvider(transport=httpx.MockTransport(oversize_handler), retry_delays=())
    with pytest.raises(ProviderError) as too_big:
        asyncio.run(big_provider.poll("fal-ai/wan-t2v::req-big"))
    assert too_big.value.error_code == "generation_failed"


def test_worker_job_timeout_cancels_provider_and_refunds_once(fal_env, monkeypatch):
    monkeypatch.setenv("JOB_TIMEOUT_SECONDS", "5")
    get_settings.cache_clear()
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(worker, "SessionLocal", sessions)
    class SilentRedis:
        def publish(self, channel: str, version: str) -> None:
            pass

    monkeypatch.setattr(realtime, "redis_client", lambda: SilentRedis())

    cancelled_ids: list[str] = []

    class CancelSpyProvider:
        async def cancel(self, external_id: str) -> bool:
            cancelled_ids.append(external_id)
            return True

    monkeypatch.setattr(worker, "get_provider", lambda name=None: CancelSpyProvider())
    with sessions() as db:
        user = User(email="timeout@example.com", password_hash="unused", credits_balance=5)
        db.add(user)
        db.commit()
        job, _ = create_job(
            db, user.id, TextJobRequest(mode="text_to_video", prompt="Slow"), "timeout-key-01"
        )
        job.status = "processing"
        job.provider_job_id = "fal-ai/wan-t2v::slow-req"
        job.started_at = utc_now() - timedelta(seconds=30)
        db.commit()

    worker.run_job(str(job.id))
    worker.run_job(str(job.id))
    with sessions() as db:
        refreshed = db.get(Job, job.id)
        assert refreshed.status == "failed"
        assert refreshed.error_code == "provider_timeout"
        assert db.get(User, user.id).credits_balance == 5
    assert cancelled_ids == ["fal-ai/wan-t2v::slow-req"]
    engine.dispose()
