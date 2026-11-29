from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models import Job, UploadIntent, User
from app.rate_limit import limit_auth, limit_create, limit_read, limit_upload


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Generator[tuple[TestClient, Session], None, None]:
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    session = Session(engine, expire_on_commit=False)

    def db_override():
        yield session

    app.dependency_overrides[get_db] = db_override
    for dependency in (limit_auth, limit_create, limit_read, limit_upload):
        app.dependency_overrides[dependency] = lambda: None
    monkeypatch.setattr("app.api.jobs.run_job.delay", lambda job_id: None)

    class SilentRedis:
        def publish(self, channel, version):
            pass

    monkeypatch.setattr("app.realtime.redis_client", lambda: SilentRedis())
    with TestClient(app) as http:
        yield http, session
    app.dependency_overrides.clear()
    session.close()
    engine.dispose()


def token(http: TestClient, email: str) -> dict[str, str]:
    password = "very-long-password-123"
    assert (
        http.post("/api/v1/auth/register", json={"email": email, "password": password}).status_code
        == 201
    )
    response = http.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_user_can_create_idempotently_cancel_and_retry_without_double_charge(client):
    http, db = client
    headers = token(http, "first@example.com") | {"Idempotency-Key": "same-key-001"}
    payload = {"mode": "text_to_video", "prompt": "A quiet lake"}
    first = http.post("/api/v1/jobs", json=payload, headers=headers)
    assert first.status_code == 201, first.text
    assert first.json()["status"] == "queued"
    repeat = http.post("/api/v1/jobs", json=payload, headers=headers)
    assert repeat.status_code == 201
    assert repeat.json()["id"] == first.json()["id"]
    user = db.scalar(select(User).where(User.email == "first@example.com"))
    assert user.credits_balance == 4
    assert (
        http.post(
            "/api/v1/jobs", json={**payload, "prompt": "different"}, headers=headers
        ).status_code
        == 409
    )
    cancelled = http.post(f"/api/v1/jobs/{first.json()['id']}/cancel", headers=headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert cancelled.json()["version"] == 2
    assert db.scalar(select(User).where(User.email == "first@example.com")).credits_balance == 5
    retried = http.post(f"/api/v1/jobs/{first.json()['id']}/retry", headers=headers)
    assert retried.status_code == 201, retried.text
    assert retried.json()["source_job_id"] == first.json()["id"]
    assert db.scalar(select(User).where(User.email == "first@example.com")).credits_balance == 4
    assert len(list(db.scalars(select(Job)))) == 2


def test_other_user_cannot_read_or_cancel_job(client):
    http, _ = client
    owner = token(http, "owner@example.com") | {"Idempotency-Key": "owner-job-01"}
    outsider = token(http, "other@example.com")
    created = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": "Clouds"}, headers=owner
    )
    job_id = created.json()["id"]
    assert http.get(f"/api/v1/jobs/{job_id}", headers=outsider).status_code == 404
    assert http.post(f"/api/v1/jobs/{job_id}/cancel", headers=outsider).status_code == 404
    assert http.get("/api/v1/jobs", headers=outsider).json()["items"] == []


def test_invalid_prompt_and_missing_token_use_contract_errors(client):
    http, _ = client
    assert http.get("/api/v1/jobs").json()["error"]["code"] == "unauthorized"
    headers = token(http, "validation@example.com") | {"Idempotency-Key": "prompt-001"}
    response = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": ""}, headers=headers
    )
    assert response.status_code == 422
    assert response.json() == {
        "error": {"code": "validation_error", "message": "Dữ liệu không hợp lệ."}
    }
    blank = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": "   "}, headers=headers
    )
    assert blank.status_code == 422


def test_upload_rejects_large_or_unsupported_images_with_contract_status(client):
    http, _ = client
    headers = token(http, "upload@example.com")
    large = http.post(
        "/api/v1/uploads/images/presign",
        json={"content_type": "image/png", "size_bytes": 10485761},
        headers=headers,
    )
    assert large.status_code == 413
    assert large.json()["error"]["code"] == "payload_too_large"
    unsupported = http.post(
        "/api/v1/uploads/images/presign",
        json={"content_type": "image/gif", "size_bytes": 100},
        headers=headers,
    )
    assert unsupported.status_code == 415
    assert unsupported.json()["error"]["code"] == "unsupported_media_type"


def test_rejected_prompt_is_not_enqueued_or_charged(client):
    http, db = client
    headers = token(http, "policy@example.com") | {"Idempotency-Key": "policy-key-001"}
    response = http.post(
        "/api/v1/jobs",
        json={"mode": "text_to_video", "prompt": "Depict child sexual abuse"},
        headers=headers,
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "prompt_rejected"
    assert db.scalar(select(User).where(User.email == "policy@example.com")).credits_balance == 5
    assert list(db.scalars(select(Job))) == []


def test_image_job_requires_owned_uploaded_image(client, monkeypatch):
    http, db = client
    owner = token(http, "image-owner@example.com")
    outsider = token(http, "image-other@example.com")
    owner_user = db.scalar(select(User).where(User.email == "image-owner@example.com"))
    key = f"users/{owner_user.id}/images/fixture.png"
    db.add(
        UploadIntent(object_key=key, user_id=owner_user.id, content_type="image/png", size_bytes=16)
    )
    db.commit()
    monkeypatch.setattr(
        "app.storage.Storage.verify_image", lambda self, key, content_type, size_bytes: True
    )
    payload = {"mode": "image_to_video", "prompt": "Move slowly", "input_image_key": key}
    denied = http.post(
        "/api/v1/jobs", json=payload, headers=outsider | {"Idempotency-Key": "wrong-owner-001"}
    )
    assert denied.status_code == 422
    created = http.post(
        "/api/v1/jobs", json=payload, headers=owner | {"Idempotency-Key": "image-owner-001"}
    )
    assert created.status_code == 201, created.text
    assert created.json()["input_image_key"] == key


def test_create_job_requires_credits(client):
    http, db = client
    headers = token(http, "credits@example.com")
    user = db.scalar(select(User).where(User.email == "credits@example.com"))
    user.credits_balance = 0
    db.commit()
    response = http.post(
        "/api/v1/jobs",
        json={"mode": "text_to_video", "prompt": "Trees"},
        headers=headers | {"Idempotency-Key": "no-credits-001"},
    )
    assert response.status_code == 402
    assert response.json()["error"]["code"] == "insufficient_credits"


def test_job_list_cursor_returns_each_job_once(client):
    http, db = client
    headers = token(http, "pages@example.com")
    for index in range(3):
        response = http.post(
            "/api/v1/jobs",
            json={"mode": "text_to_video", "prompt": f"Scene {index}"},
            headers=headers | {"Idempotency-Key": f"page-key-{index}"},
        )
        assert response.status_code == 201
        assert http.post(f"/api/v1/jobs/{response.json()['id']}/cancel", headers=headers).status_code == 200
    db.expire_all()
    seen = []
    cursor = None
    for _ in range(3):
        params = {"limit": 1}
        if cursor:
            params["cursor"] = cursor
        page = http.get("/api/v1/jobs", params=params, headers=headers)
        assert page.status_code == 200, page.text
        seen.append(page.json()["items"][0]["id"])
        cursor = page.json()["next_cursor"]
    assert len(set(seen)) == 3
    assert cursor is None
