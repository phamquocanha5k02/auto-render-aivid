from collections.abc import Generator
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from test_api_lifecycle import token

from app.config import get_settings
from app.db import Base, get_db
from app.main import app
from app.models import CreditTransaction, Job, User
from app.rate_limit import limit_auth, limit_create, limit_read, limit_upload
from app.schemas import TextJobRequest
from app.services.credits import adjust_credits, refund
from app.services.jobs import create_job


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch) -> Generator[tuple[TestClient, Session], None, None]:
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

    class SilentRedis:
        def publish(self, channel, version):
            pass

    monkeypatch.setattr("app.realtime.redis_client", lambda: SilentRedis())
    with TestClient(app) as http:
        yield http, db
    app.dependency_overrides.clear()
    db.close()
    engine.dispose()


def make_admin(http: TestClient, db: Session, email: str = "admin@example.com") -> dict[str, str]:
    headers = token(http, email)
    admin = db.scalar(select(User).where(User.email == email))
    admin.role = "admin"
    db.commit()
    return headers


def test_owner_reads_balance_and_paginated_credit_history(client):
    http, _ = client
    owner = token(http, "ledger@example.com") | {"Idempotency-Key": "ledger-job-001"}
    other = token(http, "ledger-other@example.com")
    created = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": "Sky"}, headers=owner
    )
    assert created.status_code == 201
    assert created.json()["created_at"].endswith("Z")
    assert http.post(f"/api/v1/jobs/{created.json()['id']}/cancel", headers=owner).status_code == 200
    balance = http.get("/api/v1/credits/balance", headers=owner)
    assert balance.status_code == 200
    assert balance.json() == {"balance": 5}
    first = http.get("/api/v1/credits/transactions?limit=1", headers=owner)
    assert first.status_code == 200
    assert first.json()["items"][0]["kind"] == "refund"
    assert first.json()["items"][0]["amount"] == 1
    assert first.json()["items"][0]["reason"] is None
    assert first.json()["items"][0]["actor_user_id"] is None
    assert first.json()["items"][0]["created_at"].endswith("Z")
    assert first.json()["next_cursor"]
    second = http.get(
        "/api/v1/credits/transactions",
        params={"limit": 1, "cursor": first.json()["next_cursor"]},
        headers=owner,
    )
    assert [item["kind"] for item in second.json()["items"]] == ["reserve"]
    assert second.json()["items"][0]["amount"] == -1
    assert second.json()["next_cursor"] is None
    assert http.get("/api/v1/credits/transactions", headers=other).json() == {
        "items": [],
        "next_cursor": None,
    }
    bad_cursor = http.get("/api/v1/credits/transactions?cursor=not-valid", headers=owner)
    assert bad_cursor.status_code == 422
    assert bad_cursor.json()["error"]["code"] == "validation_error"
    empty_job_cursor = http.get("/api/v1/jobs?cursor=", headers=owner)
    assert empty_job_cursor.status_code == 422


def test_unauthenticated_and_regular_user_cannot_access_protected_routes(client):
    http, _ = client
    headers = token(http, "regular@example.com")
    user_id = str(uuid4())
    job_id = str(uuid4())
    get_paths = [
        "/api/v1/admin/users",
        f"/api/v1/admin/users/{user_id}",
        f"/api/v1/admin/users/{user_id}/credits/transactions",
        "/api/v1/admin/jobs",
        f"/api/v1/admin/jobs/{job_id}",
    ]
    for path in ["/api/v1/credits/balance", "/api/v1/credits/transactions", *get_paths]:
        unauth = http.get(path)
        assert unauth.status_code == 401, path
        assert unauth.json()["error"]["code"] == "unauthorized"
    for path in get_paths:
        response = http.get(path, headers=headers)
        assert response.status_code == 403, path
        assert response.json()["error"]["code"] == "forbidden"
    assert (
        http.post(
            f"/api/v1/admin/users/{user_id}/credits",
            json={"amount": 1, "reason": "Support credit"},
            headers=headers | {"Idempotency-Key": "forbidden-001"},
        ).status_code
        == 403
    )
    assert http.post(f"/api/v1/admin/jobs/{job_id}/cancel", headers=headers).status_code == 403


def test_admin_adjustment_is_audited_idempotent_validated_and_cannot_overdraw(client, monkeypatch):
    http, db = client
    admin_headers = make_admin(http, db) | {"Idempotency-Key": "adjust-key-001"}
    token(http, "target@example.com")
    target = db.scalar(select(User).where(User.email == "target@example.com"))
    path = f"/api/v1/admin/users/{target.id}/credits"
    body = {"amount": -2, "reason": "  Manual correction  "}
    first = http.post(path, json=body, headers=admin_headers)
    assert first.status_code == 201, first.text
    assert first.json()["kind"] == "adjustment"
    assert first.json()["job_id"] is None
    assert first.json()["balance_after"] == 3
    assert first.json()["actor_user_id"] == str(
        db.scalar(select(User).where(User.email == "admin@example.com")).id
    )
    assert first.json()["reason"] == "Manual correction"
    repeated = http.post(
        path, json={"amount": -2, "reason": "Manual correction"}, headers=admin_headers
    )
    assert repeated.status_code == 201
    assert repeated.json()["id"] == first.json()["id"]
    assert db.get(User, target.id).credits_balance == 3
    changed = http.post(path, json={"amount": -3, "reason": "Different"}, headers=admin_headers)
    assert changed.status_code == 409
    assert changed.json()["error"]["code"] == "conflict"
    overdraw = http.post(
        path,
        json={"amount": -4, "reason": "Too much"},
        headers=admin_headers | {"Idempotency-Key": "adjust-key-002"},
    )
    assert overdraw.status_code == 409
    assert db.get(User, target.id).credits_balance == 3
    grant = http.post(
        path,
        json={"amount": 4, "reason": "Promo bonus"},
        headers=admin_headers | {"Idempotency-Key": "adjust-key-003"},
    )
    assert grant.status_code == 201
    assert grant.json()["balance_after"] == 7
    assert db.get(User, target.id).credits_balance == 7
    assert len(list(db.scalars(select(CreditTransaction)))) == 2

    # Validation checks: zero, boolean, blank reason, short Idempotency-Key, missing user.
    for invalid_body in (
        {"amount": 0, "reason": "Zero adjustment"},
        {"amount": True, "reason": "Boolean amount"},
        {"amount": 2, "reason": "   "},
        {"amount": 1_000_001, "reason": "Exceeds max"},
    ):
        resp = http.post(
            path,
            json=invalid_body,
            headers=admin_headers | {"Idempotency-Key": f"bad-{uuid4().hex[:12]}"},
        )
        assert resp.status_code == 422, invalid_body
        assert resp.json()["error"]["code"] == "validation_error"
    short_key = http.post(
        path,
        json={"amount": 1, "reason": "Valid reason"},
        headers=make_admin(http, db, "admin2@example.com") | {"Idempotency-Key": "short"},
    )
    assert short_key.status_code == 422
    missing_target = http.post(
        f"/api/v1/admin/users/{UUID(int=0)}/credits",
        json={"amount": 1, "reason": "Missing target"},
        headers=admin_headers | {"Idempotency-Key": "missing-user-001"},
    )
    assert missing_target.status_code == 404
    assert missing_target.json()["error"]["code"] == "not_found"

    # Rate limit check on POST /admin/users/{user_id}/credits
    class ExhaustedRedis:
        def incr(self, key: str) -> int:
            return 99

        def ttl(self, key: str) -> int:
            return 25

        def expire(self, key: str, seconds: int) -> None:
            pass

    monkeypatch.setattr("app.rate_limit.redis_client", lambda: ExhaustedRedis())
    app.dependency_overrides.pop(limit_create)
    try:
        limited = http.post(
            path,
            json={"amount": 1, "reason": "Rate limited"},
            headers=admin_headers | {"Idempotency-Key": "adjust-rate-001"},
        )
        assert limited.status_code == 429
        assert limited.headers["Retry-After"] == "25"
        assert limited.json()["error"]["code"] == "rate_limited"
    finally:
        app.dependency_overrides[limit_create] = lambda: None


def test_admin_lists_users_jobs_and_cancels_foreign_job(client):
    http, db = client
    admin = make_admin(http, db)
    owner = token(http, "job-owner@example.com") | {"Idempotency-Key": "admin-job-001"}
    job = http.post(
        "/api/v1/jobs", json={"mode": "text_to_video", "prompt": "Lake"}, headers=owner
    ).json()
    user_id = job["user_id"]

    # Cursor pagination across admin users
    first_page = http.get("/api/v1/admin/users?limit=1", headers=admin)
    assert first_page.status_code == 200
    assert len(first_page.json()["items"]) == 1
    assert first_page.json()["next_cursor"]
    second_page = http.get(
        "/api/v1/admin/users",
        params={"limit": 10, "cursor": first_page.json()["next_cursor"]},
        headers=admin,
    )
    assert second_page.status_code == 200
    seen_ids = {
        item["id"] for item in [*first_page.json()["items"], *second_page.json()["items"]]
    }
    assert seen_ids == {str(user.id) for user in db.scalars(select(User))}

    user = http.get(f"/api/v1/admin/users/{user_id}", headers=admin)
    assert user.status_code == 200
    assert user.json()["credits_balance"] == 4
    jobs = http.get(
        "/api/v1/admin/jobs", params={"user_id": user_id, "status": "queued"}, headers=admin
    )
    assert jobs.status_code == 200
    assert [item["id"] for item in jobs.json()["items"]] == [job["id"]]
    assert http.get(f"/api/v1/admin/jobs/{job['id']}", headers=admin).status_code == 200
    assert http.get(f"/api/v1/admin/jobs/{UUID(int=0)}", headers=admin).status_code == 404

    cancelled = http.post(f"/api/v1/admin/jobs/{job['id']}/cancel", headers=admin)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    # Second cancel is idempotent (200) and does not refund twice
    cancelled_again = http.post(f"/api/v1/admin/jobs/{job['id']}/cancel", headers=admin)
    assert cancelled_again.status_code == 200
    assert cancelled_again.json()["version"] == cancelled.json()["version"]
    assert http.get(f"/api/v1/admin/users/{user_id}", headers=admin).json()["credits_balance"] == 5

    # Completed job cannot be cancelled by admin (409)
    db_job = db.get(Job, UUID(job["id"]))
    db_job.status = "completed"
    db.commit()
    assert http.post(f"/api/v1/admin/jobs/{job['id']}/cancel", headers=admin).status_code == 409
    assert http.post(f"/api/v1/admin/jobs/{UUID(int=0)}/cancel", headers=admin).status_code == 404

    history = http.get(f"/api/v1/admin/users/{user_id}/credits/transactions", headers=admin)
    assert [item["kind"] for item in history.json()["items"]] == ["refund", "reserve"]
    assert http.get(f"/api/v1/admin/users/{UUID(int=0)}", headers=admin).status_code == 404
    assert (
        http.get(
            f"/api/v1/admin/users/{UUID(int=0)}/credits/transactions", headers=admin
        ).status_code
        == 404
    )


def test_job_concurrency_limit_applies_to_create_and_retry_without_charging(client):
    http, db = client
    headers = token(http, "quota@example.com")
    body = {"mode": "text_to_video", "prompt": "Sky"}
    # Create and cancel one job first so we have a retryable source job
    seed = http.post(
        "/api/v1/jobs", json=body, headers=headers | {"Idempotency-Key": "quota-seed"}
    ).json()
    assert http.post(f"/api/v1/jobs/{seed['id']}/cancel", headers=headers).status_code == 200

    ids = []
    for index in range(2):
        response = http.post(
            "/api/v1/jobs",
            json=body,
            headers=headers | {"Idempotency-Key": f"quota-key-{index}"},
        )
        assert response.status_code == 201
        ids.append(response.json()["id"])
    denied = http.post(
        "/api/v1/jobs", json=body, headers=headers | {"Idempotency-Key": "quota-key-2"}
    )
    assert denied.status_code == 429
    assert int(denied.headers["Retry-After"]) >= 1
    assert denied.json()["error"]["code"] == "rate_limited"
    denied_retry = http.post(
        f"/api/v1/jobs/{seed['id']}/retry",
        headers=headers | {"Idempotency-Key": "quota-retry-denied"},
    )
    assert denied_retry.status_code == 429
    assert int(denied_retry.headers["Retry-After"]) >= 1
    repeat = http.post(
        "/api/v1/jobs", json=body, headers=headers | {"Idempotency-Key": "quota-key-0"}
    )
    assert repeat.status_code == 201
    assert repeat.json()["id"] == ids[0]
    user = db.scalar(select(User).where(User.email == "quota@example.com"))
    assert user.credits_balance == 3
    assert http.post(f"/api/v1/jobs/{ids[0]}/cancel", headers=headers).status_code == 200
    allowed = http.post(
        "/api/v1/jobs", json=body, headers=headers | {"Idempotency-Key": "quota-key-2"}
    )
    assert allowed.status_code == 201
    assert user.credits_balance == 3


def test_admin_emails_setting_bootstraps_admin_on_register(client, monkeypatch):
    http, _ = client
    monkeypatch.setenv("ADMIN_EMAILS", "boss@example.com, ops@example.com")
    get_settings.cache_clear()
    try:
        res = http.post(
            "/api/v1/auth/register",
            json={"email": "OPS@example.com", "password": "very-long-password-123"},
        )
        assert res.status_code == 201
        assert res.json()["role"] == "admin"
        normal = http.post(
            "/api/v1/auth/register",
            json={"email": "member@example.com", "password": "very-long-password-123"},
        )
        assert normal.status_code == 201
        assert normal.json()["role"] == "user"
    finally:
        get_settings.cache_clear()


def test_idempotency_race_and_repeated_refund_preserve_ledger_invariants(client, monkeypatch):
    http, db = client
    admin_headers = make_admin(http, db, "race-admin@example.com")
    user_headers = token(http, "race-user@example.com")
    admin = db.scalar(select(User).where(User.email == "race-admin@example.com"))
    user = db.scalar(select(User).where(User.email == "race-user@example.com"))
    assert admin_headers and user_headers

    # Create job and verify repeated refund() is idempotent
    job, created = create_job(
        db, user.id, TextJobRequest(mode="text_to_video", prompt="Waves"), "race-job-001"
    )
    assert created is True
    refund(db, job)
    db.commit()
    refund(db, job)
    db.commit()
    assert db.get(User, user.id).credits_balance == 5

    # Simulate IntegrityError race on adjust_credits where concurrent request committed first
    committed = adjust_credits(db, admin.id, user.id, 2, "Concurrent grant", "race-adj-001")
    real_find = "app.services.credits._find_adjustment"
    calls = 0

    def hide_first_lookup(session, actor_id, target_id, key):
        nonlocal calls
        calls += 1
        if calls == 1:
            return None
        return session.get(CreditTransaction, committed.id)

    real_commit = db.commit

    def fail_commit_once():
        raise IntegrityError("INSERT", {}, Exception("duplicate key"))

    monkeypatch.setattr(real_find, hide_first_lookup)
    monkeypatch.setattr(db, "commit", fail_commit_once)
    replayed = adjust_credits(db, admin.id, user.id, 2, "Concurrent grant", "race-adj-001")
    assert replayed.id == committed.id
    calls = 0
    with pytest.raises( Exception ) as mismatch:
        adjust_credits(db, admin.id, user.id, 3, "Different", "race-adj-001")
    assert getattr(mismatch.value, "status_code", None) == 409
    monkeypatch.setattr(db, "commit", real_commit)
    assert db.get(User, user.id).credits_balance == 7
