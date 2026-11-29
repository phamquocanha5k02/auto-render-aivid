from collections.abc import Generator

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import realtime, worker
from app.db import Base
from app.models import Job, User
from app.providers.base import PollResult, Submission
from app.schemas import TextJobRequest
from app.services.jobs import cancel_job, create_job


class FakeStorage:
    def __init__(self):
        self.saved = []

    def save_video(self, key: str, content: bytes) -> None:
        self.saved.append((key, content))


class FakeProvider:
    def __init__(self, result: PollResult | Exception, before_poll=None):
        self.result = result
        self.before_poll = before_poll

    async def submit(self, request):
        return Submission(external_id=request.job_id)

    async def poll(self, external_id):
        if self.before_poll:
            self.before_poll()
        if isinstance(self.result, Exception):
            raise self.result
        return self.result

    async def cancel(self, external_id):
        return True


@pytest.fixture
def database(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[tuple[sessionmaker, Job, User], None, None]:
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    sessions = sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr(worker, "SessionLocal", sessions)

    class SilentRedis:
        def publish(self, channel, version):
            pass

    monkeypatch.setattr(realtime, "redis_client", lambda: SilentRedis())
    with sessions() as db:
        user = User(email="worker@example.com", password_hash="unused", credits_balance=5)
        db.add(user)
        db.commit()
        job, _ = create_job(
            db, user.id, TextJobRequest(mode="text_to_video", prompt="Sunset"), "worker-key-001"
        )
    yield sessions, job, user
    engine.dispose()


def test_worker_saves_video_before_completing(database, monkeypatch):
    sessions, job, _ = database
    storage = FakeStorage()
    monkeypatch.setattr(worker, "Storage", lambda: storage)
    monkeypatch.setattr(
        worker, "get_provider", lambda name: FakeProvider(PollResult("completed", 100, b"video"))
    )
    worker.run_job(str(job.id))
    with sessions() as db:
        current = db.get(Job, job.id)
        assert current.status == "completed"
        assert current.progress == 100
        assert current.output_key == f"users/{job.user_id}/videos/{job.id}.mp4"
        assert storage.saved == [(current.output_key, b"video")]


def test_late_completion_cannot_replace_cancelled_job(database, monkeypatch):
    sessions, job, user = database
    storage = FakeStorage()
    monkeypatch.setattr(worker, "Storage", lambda: storage)

    def cancel_during_poll():
        with sessions() as db:
            cancel_job(db, user.id, job.id)

    monkeypatch.setattr(
        worker,
        "get_provider",
        lambda name: FakeProvider(PollResult("completed", 100, b"video"), cancel_during_poll),
    )
    worker.run_job(str(job.id))
    with sessions() as db:
        current = db.get(Job, job.id)
        assert current.status == "cancelled"
        assert current.output_key is None
        assert db.scalar(select(User).where(User.id == user.id)).credits_balance == 5


def test_provider_failure_refunds_once(database, monkeypatch):
    sessions, job, user = database
    monkeypatch.setattr(worker, "Storage", FakeStorage)
    monkeypatch.setattr(
        worker, "get_provider", lambda name: FakeProvider(RuntimeError("secret provider details"))
    )
    worker.run_job(str(job.id))
    worker.run_job(str(job.id))
    with sessions() as db:
        current = db.get(Job, job.id)
        assert current.status == "failed"
        assert current.error_code == "provider_unavailable"
        assert db.get(User, user.id).credits_balance == 5


def test_worker_publishes_only_committed_start_and_completion(database, monkeypatch):
    sessions, job, _ = database
    observed = []

    class RedisObserver:
        def publish(self, channel, version):
            with sessions() as db:
                current = db.get(Job, job.id)
                observed.append((channel, int(version), current.version, current.status))

    monkeypatch.setattr(realtime, "redis_client", lambda: RedisObserver())
    monkeypatch.setattr(worker, "Storage", FakeStorage)
    monkeypatch.setattr(
        worker,
        "get_provider",
        lambda name: FakeProvider(PollResult("completed", 100, b"video")),
    )
    worker.run_job(str(job.id))
    assert observed == [
        (f"jobs:{job.id}:events", 2, 2, "processing"),
        (f"jobs:{job.id}:events", 4, 4, "completed"),
    ]


def test_cancel_publishes_committed_terminal_state(database, monkeypatch):
    sessions, job, user = database
    observed = []

    class RedisObserver:
        def publish(self, channel, version):
            with sessions() as db:
                current = db.get(Job, job.id)
                observed.append((int(version), current.version, current.status))

    monkeypatch.setattr(realtime, "redis_client", lambda: RedisObserver())
    with sessions() as db:
        cancel_job(db, user.id, job.id)
    assert observed == [(2, 2, "cancelled")]
