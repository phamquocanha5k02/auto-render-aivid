from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


def utc_now() -> datetime:
    return datetime.now(UTC)


class User(Base):
    __tablename__ = "users"
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(20), default="user")
    credits_balance: Mapped[int] = mapped_column(BigInteger, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    __table_args__ = (
        Index("ix_users_created", "created_at", "id"),
        CheckConstraint("credits_balance >= 0"),
        CheckConstraint("role IN ('user', 'admin')", name="ck_users_role"),
    )


class Job(Base):
    __tablename__ = "jobs"
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    source_job_id: Mapped[UUID | None] = mapped_column(ForeignKey("jobs.id"), nullable=True)
    mode: Mapped[str] = mapped_column(String(20))
    prompt: Mapped[str] = mapped_column(Text)
    input_image_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="queued")
    progress: Mapped[int] = mapped_column(default=0)
    version: Mapped[int] = mapped_column(BigInteger, default=1)
    provider: Mapped[str] = mapped_column(String(20))
    provider_job_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    output_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(100), nullable=True)
    idempotency_scope: Mapped[str] = mapped_column(String(100))
    idempotency_key: Mapped[str] = mapped_column(String(128))
    request_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    __table_args__ = (
        Index("ix_jobs_user_created", "user_id", "created_at", "id"),
        Index("ix_jobs_status_created", "status", "created_at"),
        Index(
            "uq_jobs_idempotency", "user_id", "idempotency_scope", "idempotency_key", unique=True
        ),
        CheckConstraint("progress >= 0 AND progress <= 100"),
        CheckConstraint("status IN ('queued', 'processing', 'completed', 'failed', 'cancelled')"),
        CheckConstraint("mode IN ('text_to_video', 'image_to_video')"),
        CheckConstraint("provider IN ('mock', 'fal', 'local')"),
        CheckConstraint("version >= 1"),
    )


class UploadIntent(Base):
    __tablename__ = "upload_intents"
    object_key: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    content_type: Mapped[str] = mapped_column(String(30))
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class CreditTransaction(Base):
    __tablename__ = "credit_transactions"
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id"), index=True)
    job_id: Mapped[UUID | None] = mapped_column(ForeignKey("jobs.id"), nullable=True)
    kind: Mapped[str] = mapped_column(String(20))
    amount: Mapped[int] = mapped_column(BigInteger)
    balance_after: Mapped[int] = mapped_column(BigInteger)
    actor_user_id: Mapped[UUID | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    __table_args__ = (
        Index("uq_credit_job_kind", "job_id", "kind", unique=True),
        Index(
            "uq_credit_adjustment_key",
            "actor_user_id",
            "user_id",
            "idempotency_key",
            unique=True,
        ),
        Index("ix_credit_user_created", "user_id", "created_at", "id"),
        CheckConstraint("amount != 0", name="ck_credit_amount_nonzero"),
        CheckConstraint("balance_after >= 0", name="ck_credit_balance_nonnegative"),
        CheckConstraint("kind IN ('reserve', 'refund', 'adjustment')", name="ck_credit_kind"),
        CheckConstraint(
            "(kind = 'adjustment' AND job_id IS NULL AND actor_user_id IS NOT NULL "
            "AND reason IS NOT NULL AND idempotency_key IS NOT NULL) "
            "OR (kind = 'reserve' AND amount < 0 AND job_id IS NOT NULL "
            "AND actor_user_id IS NULL AND reason IS NULL AND idempotency_key IS NULL) "
            "OR (kind = 'refund' AND amount > 0 AND job_id IS NOT NULL "
            "AND actor_user_id IS NULL AND reason IS NULL AND idempotency_key IS NULL)",
            name="ck_credit_ledger_shape",
        ),
    )
