from pathlib import Path
from uuid import uuid4

import pytest
import sqlalchemy as sa
from alembic.config import Config

from alembic import command
from app.config import get_settings


def _alembic_config(backend_dir: Path) -> Config:
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "alembic"))
    return cfg


def test_alembic_upgrade_preserves_data_and_guards_downgrade(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    db_file = tmp_path / "migration.db"
    db_url = f"sqlite+pysqlite:///{db_file.as_posix()}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    get_settings.cache_clear()
    backend_dir = Path(__file__).resolve().parents[1]
    cfg = _alembic_config(backend_dir)

    try:
        command.upgrade(cfg, "0001_initial")
        engine = sa.create_engine(db_url)
        user_id = uuid4().hex
        job_id = uuid4().hex
        reserve_id = uuid4().hex
        with engine.begin() as conn:
            conn.execute(
                sa.text(
                    "INSERT INTO users (id, email, password_hash, role, credits_balance, "
                    "created_at, updated_at) VALUES (:id, :email, 'hash', 'admin', 4, "
                    "'2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00')"
                ),
                {"id": user_id, "email": "admin@example.com"},
            )
            conn.execute(
                sa.text(
                    "INSERT INTO jobs (id, user_id, mode, prompt, status, progress, version, "
                    "provider, idempotency_scope, idempotency_key, request_hash, created_at, "
                    "updated_at) VALUES (:id, :uid, 'text_to_video', 'Prompt', 'queued', 0, 1, "
                    "'mock', 'create', 'idem-0001', 'hash', '2026-01-01T00:00:00+00:00', "
                    "'2026-01-01T00:00:00+00:00')"
                ),
                {"id": job_id, "uid": user_id},
            )
            conn.execute(
                sa.text(
                    "INSERT INTO credit_transactions (id, user_id, job_id, kind, amount, "
                    "balance_after, created_at) VALUES (:id, :uid, :jid, 'reserve', -1, 4, "
                    "'2026-01-01T00:00:00+00:00')"
                ),
                {"id": reserve_id, "uid": user_id, "jid": job_id},
            )

        command.upgrade(cfg, "head")
        with engine.begin() as conn:
            preserved = conn.execute(
                sa.text("SELECT kind, amount, reason FROM credit_transactions WHERE id = :id"),
                {"id": reserve_id},
            ).one()
            assert tuple(preserved) == ("reserve", -1, None)

            adj_id = uuid4().hex
            conn.execute(
                sa.text(
                    "INSERT INTO credit_transactions (id, user_id, job_id, kind, amount, "
                    "balance_after, actor_user_id, reason, idempotency_key, created_at) "
                    "VALUES (:id, :uid, NULL, 'adjustment', 5, 9, :uid, 'Bonus', 'adj-key-01', "
                    "'2026-01-01T00:01:00+00:00')"
                ),
                {"id": adj_id, "uid": user_id},
            )

        with pytest.raises(RuntimeError, match="admin credit adjustments exist"):
            command.downgrade(cfg, "0001_initial")

        with engine.begin() as conn:
            conn.execute(sa.text("DELETE FROM credit_transactions WHERE kind = 'adjustment'"))

        command.downgrade(cfg, "base")
        command.upgrade(cfg, "head")
        engine.dispose()
    finally:
        get_settings.cache_clear()
