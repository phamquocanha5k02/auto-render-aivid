from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errors import api_error
from app.models import CreditTransaction, Job, User, utc_now
from app.services.pagination import decode_cursor, encode_cursor


def _find_adjustment(
    db: Session, actor_id: UUID, user_id: UUID, key: str
) -> CreditTransaction | None:
    return db.scalar(
        select(CreditTransaction).where(
            CreditTransaction.actor_user_id == actor_id,
            CreditTransaction.user_id == user_id,
            CreditTransaction.idempotency_key == key,
        )
    )


def reserve(db: Session, user: User, job: Job, cost: int) -> None:
    if user.credits_balance < cost:
        raise api_error(402, "insufficient_credits", "Không đủ credit.")
    user.credits_balance -= cost
    user.updated_at = utc_now()
    db.add(
        CreditTransaction(
            user_id=user.id,
            job_id=job.id,
            kind="reserve",
            amount=-cost,
            balance_after=user.credits_balance,
        )
    )


def refund(db: Session, job: Job) -> None:
    user = db.scalar(
        select(User)
        .where(User.id == job.user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if user is None:
        raise RuntimeError("missing user for credit refund")
    existing = db.scalar(
        select(CreditTransaction.id).where(
            CreditTransaction.job_id == job.id, CreditTransaction.kind == "refund"
        )
    )
    if existing:
        return
    original = db.scalar(
        select(CreditTransaction).where(
            CreditTransaction.job_id == job.id, CreditTransaction.kind == "reserve"
        )
    )
    if original is None:
        raise RuntimeError("missing credit reserve")
    amount = -original.amount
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


def adjust_credits(
    db: Session, actor_id: UUID, user_id: UUID, amount: int, reason: str, key: str
) -> CreditTransaction:
    user = db.scalar(
        select(User)
        .where(User.id == user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if user is None:
        raise api_error(404, "not_found", "Không tìm thấy tài nguyên.")
    previous = _find_adjustment(db, actor_id, user_id, key)
    if previous is not None:
        if previous.amount != amount or previous.reason != reason:
            raise api_error(409, "conflict", "Idempotency-Key đã dùng cho yêu cầu khác.")
        return previous
    if user.credits_balance + amount < 0:
        raise api_error(409, "conflict", "Số dư không đủ để điều chỉnh.")
    user.credits_balance += amount
    user.updated_at = utc_now()
    entry = CreditTransaction(
        user_id=user_id,
        job_id=None,
        kind="adjustment",
        amount=amount,
        balance_after=user.credits_balance,
        actor_user_id=actor_id,
        reason=reason,
        idempotency_key=key,
    )
    db.add(entry)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raced = _find_adjustment(db, actor_id, user_id, key)
        if raced is not None:
            if raced.amount != amount or raced.reason != reason:
                raise api_error(
                    409, "conflict", "Idempotency-Key đã dùng cho yêu cầu khác."
                ) from None
            return raced
        raise api_error(409, "conflict", "Yêu cầu xung đột với trạng thái hiện tại.") from None
    return entry


def list_transactions(
    db: Session, user_id: UUID, limit: int, cursor: str | None
) -> tuple[list[CreditTransaction], str | None]:
    stmt = select(CreditTransaction).where(CreditTransaction.user_id == user_id)
    if cursor:
        created_at, entry_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(
                CreditTransaction.created_at < created_at,
                and_(
                    CreditTransaction.created_at == created_at,
                    CreditTransaction.id < entry_id,
                ),
            )
        )
    entries = list(
        db.scalars(
            stmt.order_by(CreditTransaction.created_at.desc(), CreditTransaction.id.desc()).limit(
                limit + 1
            )
        )
    )
    next_cursor = encode_cursor(entries[limit - 1].created_at, entries[limit - 1].id) if len(entries) > limit else None
    return entries[:limit], next_cursor
