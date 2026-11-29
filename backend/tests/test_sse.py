from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool
from test_api_lifecycle import token

from app.db import Base, get_db
from app.main import app
from app.models import Job
from app.rate_limit import limit_auth, limit_create, limit_events, limit_read, limit_upload
from app.realtime import stream_job_events


class FakePubSub:
    def __init__(self, on_subscribe=None):
        self.on_subscribe = on_subscribe

    def subscribe(self, channel):
        if self.on_subscribe:
            self.on_subscribe()

    def get_message(self, timeout):
        return None

    def close(self):
        pass


class FakeRedis:
    def __init__(self, pubsub=None):
        self.subscription = pubsub or FakePubSub()
        self.count = 0

    def pubsub(self, ignore_subscribe_messages):
        return self.subscription

    def incr(self, key):
        self.count += 1
        return self.count

    def expire(self, key, seconds):
        pass

    def ttl(self, key):
        return 42


@pytest.fixture(autouse=True)
def sse_dependencies(monkeypatch, sse_client):
    _, db = sse_client
    monkeypatch.setattr("app.realtime.redis_client", lambda: FakeRedis())
    monkeypatch.setattr(
        "app.realtime.SessionLocal", sessionmaker(db.get_bind(), expire_on_commit=False)
    )
    app.dependency_overrides[limit_events] = lambda: None
    yield
    app.dependency_overrides.pop(limit_events, None)


@pytest.fixture
def sse_client(monkeypatch):
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    db = Session(engine, expire_on_commit=False)

    def db_override():
        yield db

    app.dependency_overrides[get_db] = db_override
    for dependency in (limit_auth, limit_create, limit_read, limit_upload):
        app.dependency_overrides[dependency] = lambda: None
    monkeypatch.setattr("app.api.jobs.run_job.delay", lambda job_id: None)
    with TestClient(app) as http:
        yield http, db
    app.dependency_overrides.clear()
    db.close()
    engine.dispose()


def test_events_require_bearer_token_before_stream(sse_client):
    http, _ = sse_client
    response = http.get("/api/v1/jobs/00000000-0000-0000-0000-000000000000/events")
    assert response.status_code == 401
    assert response.headers["content-type"].startswith("application/json")
    assert response.json() == {"error": {"code": "unauthorized", "message": "Cần đăng nhập."}}


def test_events_hide_other_users_jobs_before_stream(sse_client):
    http, _ = sse_client
    owner = token(http, "sse-owner@example.com") | {"Idempotency-Key": "sse-owner-001"}
    outsider = token(http, "sse-outsider@example.com")
    created = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": "Sky"}, headers=owner
    )
    response = http.get(f"/api/v1/jobs/{created.json()['id']}/events", headers=outsider)
    assert response.status_code == 404
    assert response.headers["content-type"].startswith("application/json")
    assert response.json() == {
        "error": {"code": "not_found", "message": "Không tìm thấy tài nguyên."}
    }


def test_terminal_job_sends_snapshot_and_closes(sse_client):
    http, _ = sse_client
    headers = token(http, "sse-terminal@example.com") | {"Idempotency-Key": "sse-term-001"}
    created = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": "Sky"}, headers=headers
    )
    job_id = created.json()["id"]
    assert http.post(f"/api/v1/jobs/{job_id}/cancel", headers=headers).status_code == 200
    response = http.get(
        f"/api/v1/jobs/{job_id}/events",
        headers=headers | {"Accept": "text/event-stream", "Last-Event-ID": "1"},
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/event-stream")
    assert response.headers["cache-control"] == "no-cache"
    assert response.text.startswith("retry: 3000\n\nevent: job.snapshot\nid: 2\ndata: ")
    assert '"status":"cancelled"' in response.text
    assert f'"id":"{job_id}"' in response.text
    assert response.text.count("event: ") == 1


def test_events_limit_returns_json_and_retry_after_before_stream(sse_client, monkeypatch):
    http, _ = sse_client
    headers = token(http, "sse-limit@example.com") | {"Idempotency-Key": "sse-limit-001"}
    created = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": "Sky"}, headers=headers
    )
    redis = FakeRedis()
    redis.count = 30
    monkeypatch.setattr("app.rate_limit.redis_client", lambda: redis)
    app.dependency_overrides.pop(limit_events)
    response = http.get(f"/api/v1/jobs/{created.json()['id']}/events", headers=headers)
    assert response.status_code == 429
    assert response.headers["content-type"].startswith("application/json")
    assert response.headers["retry-after"] == "42"
    assert response.json() == {"error": {"code": "rate_limited", "message": "Thử lại sau."}}


def test_subscribe_happens_before_snapshot_and_snapshot_wins_race(sse_client, monkeypatch):
    http, db = sse_client
    headers = token(http, "sse-race@example.com") | {"Idempotency-Key": "sse-race-001"}
    created = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": "Sky"}, headers=headers
    )
    job_id = created.json()["id"]
    job = db.scalar(select(Job).where(Job.id == UUID(job_id)))

    def commit_on_subscribe():
        job.status = "processing"
        job.progress = 20
        job.version += 1
        db.commit()

    redis = FakeRedis(FakePubSub(commit_on_subscribe))
    monkeypatch.setattr("app.realtime.redis_client", lambda: redis)
    stream = stream_job_events(job.id, job.user_id)
    assert next(stream) == "retry: 3000\n\n"
    snapshot = next(stream)
    assert snapshot.startswith("event: job.snapshot\nid: 2\n")
    assert '"status":"processing"' in snapshot
    assert '"progress":20' in snapshot
    stream.close()


def test_committed_progress_and_terminal_state_are_streamed(sse_client):
    http, db = sse_client
    headers = token(http, "sse-live@example.com") | {"Idempotency-Key": "sse-live-001"}
    created = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": "Sky"}, headers=headers
    )
    job = db.scalar(select(Job).where(Job.id == UUID(created.json()["id"])))
    stream = stream_job_events(job.id, job.user_id)
    assert next(stream) == "retry: 3000\n\n"
    assert next(stream).startswith("event: job.snapshot\nid: 1\n")
    job.status = "processing"
    job.progress = 25
    job.version = 2
    db.commit()
    assert next(stream).startswith("event: job.progress\nid: 2\n")
    job.status = "failed"
    job.error_code = "provider_unavailable"
    job.version = 3
    db.commit()
    assert next(stream).startswith("event: job.failed\nid: 3\n")
    with pytest.raises(StopIteration):
        next(stream)
