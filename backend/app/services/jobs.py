import base64
import binascii
import hashlib
import json
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.errors import api_error
from app.models import CreditTransaction, Job, UploadIntent, User, utc_now
from app.schemas import ImageJobRequest, JobResponse, TextJobRequest
from app.storage import Storage


def public_job(job: Job, storage: Storage | None = None) -> JobResponse:
    url = None
    expires = None
    if job.status == "completed" and job.output_key:
        url, expires = (storage or Storage()).presign_download(job.output_key)
    return JobResponse.model_validate(
        {
            "id": job.id,
            "user_id": job.user_id,
            "source_job_id": job.source_job_id,
            "mode": job.mode,
            "prompt": job.prompt,
            "input_image_key": job.input_image_key,
            "status": job.status,
            "progress": job.progress,
            "version": job.version,
            "provider": job.provider,
            "output_url": url,
            "output_url_expires_at": expires,
            "error_code": job.error_code,
            "created_at": job.created_at,
            "updated_at": job.updated_at,
            "started_at": job.started_at,
            "finished_at": job.finished_at,
        }
    )


def owned_job(db: Session, user_id: UUID, job_id: UUID, lock: bool = False) -> Job:
    stmt = select(Job).where(Job.id == job_id, Job.user_id == user_id)
    if lock:
        stmt = stmt.with_for_update()
    job = db.scalar(stmt)
    if job is None:
        raise api_error(404, "not_found", "Không tìm thấy tài nguyên.")
    return job


def verify_input(db: Session, user_id: UUID, key: str, storage: Storage) -> None:
    intent = db.get(UploadIntent, key)
    if intent is None or intent.user_id != user_id:
        raise api_error(422, "validation_error", "Ảnh không hợp lệ.")
    if not storage.verify_image(key, intent.content_type, intent.size_bytes):
        raise api_error(422, "validation_error", "Ảnh không hợp lệ.")


def _create(
    db: Session,
    user_id: UUID,
    mode: str,
    prompt: str,
    input_key: str | None,
    key: str,
    scope: str,
    request_hash: str,
    source_id: UUID | None = None,
    storage: Storage | None = None,
) -> tuple[Job, bool]:
    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if user is None:
        raise api_error(401, "unauthorized", "Cần đăng nhập.")
    existing = db.scalar(
        select(Job).where(
            Job.user_id == user_id, Job.idempotency_scope == scope, Job.idempotency_key == key
        )
    )
    if existing:
        if existing.request_hash != request_hash:
            raise api_error(409, "conflict", "Idempotency-Key đã dùng cho yêu cầu khác.")
        return existing, False
    normalized_prompt = " ".join(prompt.casefold().split())
    blocked = (phrase.strip().casefold() for phrase in get_settings().prompt_blocklist.split(","))
    if any(phrase and phrase in normalized_prompt for phrase in blocked):
        raise api_error(422, "prompt_rejected", "Prompt không được chấp nhận.")
    if input_key:
        verify_input(db, user_id, input_key, storage or Storage())
    cost = get_settings().job_credit_cost
    if user.credits_balance < cost:
        raise api_error(402, "insufficient_credits", "Không đủ credit.")
    user.credits_balance -= cost
    user.updated_at = utc_now()
    job = Job(
        user_id=user_id,
        source_job_id=source_id,
        mode=mode,
        prompt=prompt,
        input_image_key=input_key,
        status="queued",
        progress=0,
        version=1,
        provider=get_settings().video_provider,
        idempotency_scope=scope,
        idempotency_key=key,
        request_hash=request_hash,
    )
    db.add(job)
    db.flush()
    db.add(
        CreditTransaction(
            user_id=user_id,
            job_id=job.id,
            kind="reserve",
            amount=-cost,
            balance_after=user.credits_balance,
        )
    )
    db.commit()
    return job, True


def create_job(
    db: Session,
    user_id: UUID,
    body: TextJobRequest | ImageJobRequest,
    key: str,
    storage: Storage | None = None,
) -> tuple[Job, bool]:
    payload = body.model_dump(mode="json")
    digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    return _create(
        db,
        user_id,
        body.mode,
        body.prompt,
        payload.get("input_image_key"),
        key,
        "create",
        digest,
        storage=storage,
    )


def retry_job(
    db: Session, user_id: UUID, source_id: UUID, key: str, storage: Storage | None = None
) -> tuple[Job, bool]:
    source = owned_job(db, user_id, source_id)
    if source.status not in ("failed", "cancelled"):
        raise api_error(409, "conflict", "Chỉ có thể thử lại job đã thất bại hoặc đã hủy.")
    digest = hashlib.sha256(str(source_id).encode()).hexdigest()
    return _create(
        db,
        user_id,
        source.mode,
        source.prompt,
        source.input_image_key,
        key,
        f"retry:{source_id}",
        digest,
        source_id,
        storage,
    )


def refund(db: Session, job: Job) -> None:
    existing = db.scalar(
        select(CreditTransaction.id).where(
            CreditTransaction.job_id == job.id, CreditTransaction.kind == "refund"
        )
    )
    if existing:
        return
    user = db.scalar(select(User).where(User.id == job.user_id).with_for_update())
    reserve = db.scalar(
        select(CreditTransaction).where(
            CreditTransaction.job_id == job.id, CreditTransaction.kind == "reserve"
        )
    )
    if user is None or reserve is None:
        raise RuntimeError("missing credit reserve")
    amount = -reserve.amount
    user.credits_balance += amount
    user.updated_at = utc_now()
    db.add(
        CreditTransaction(
            user_id=user.id,
            job_id=job.id,
            kind="refund",
            amount=amount,
            balance_after=user.credits_balance,
        )
    )


def cancel_job(db: Session, user_id: UUID, job_id: UUID) -> Job:
    job = owned_job(db, user_id, job_id, lock=True)
    if job.status == "cancelled":
        return job
    if job.status in ("completed", "failed"):
        raise api_error(409, "conflict", "Job đã kết thúc.")
    job.status = "cancelled"
    job.version += 1
    job.updated_at = job.finished_at = utc_now()
    refund(db, job)
    db.commit()
    from app.realtime import publish_change

    publish_change(job.id, job.version)
    return job


def encode_cursor(job: Job) -> str:
    created_at = job.created_at
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=UTC)
    raw = f"{created_at.isoformat()}|{job.id}".encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_cursor(cursor: str) -> tuple[datetime, UUID]:
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)).decode()
        timestamp, job_id = raw.split("|", 1)
        stamp = datetime.fromisoformat(timestamp)
        if stamp.tzinfo is None:
            raise ValueError
        return stamp.astimezone(UTC), UUID(job_id)
    except (ValueError, UnicodeError, binascii.Error):
        raise api_error(422, "validation_error", "Cursor không hợp lệ.") from None


def list_jobs(
    db: Session, user_id: UUID, limit: int, cursor: str | None, status: str | None
) -> tuple[list[Job], str | None]:
    stmt = select(Job).where(Job.user_id == user_id)
    if status:
        stmt = stmt.where(Job.status == status)
    if cursor:
        created_at, job_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(Job.created_at < created_at, and_(Job.created_at == created_at, Job.id < job_id))
        )
    items = list(db.scalars(stmt.order_by(Job.created_at.desc(), Job.id.desc()).limit(limit + 1)))
    next_cursor = encode_cursor(items[limit - 1]) if len(items) > limit else None
    return items[:limit], next_cursor
