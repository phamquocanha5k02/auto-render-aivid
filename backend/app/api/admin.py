import asyncio
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy.orm import Session

from app.auth import current_admin
from app.db import get_db
from app.models import User
from app.providers.factory import get_provider
from app.rate_limit import limit_create
from app.schemas import (
    AdjustCreditsRequest,
    AdminUserResponse,
    CreditTransactionPage,
    CreditTransactionResponse,
    JobPage,
    JobResponse,
    UserPage,
)
from app.services.admin import get_job, get_user, list_jobs, list_users
from app.services.credits import adjust_credits, list_transactions
from app.services.jobs import admin_cancel_job, public_job

router = APIRouter(prefix="/admin", tags=["Admin"], dependencies=[Depends(current_admin)])
logger = logging.getLogger(__name__)


@router.get("/users", response_model=UserPage)
def users(
    db: Session = Depends(get_db),
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = Query(None, min_length=1),
) -> UserPage:
    rows, next_cursor = list_users(db, limit, cursor)
    return UserPage(items=rows, next_cursor=next_cursor)


@router.get("/users/{user_id}", response_model=AdminUserResponse)
def user(user_id: UUID, db: Session = Depends(get_db)) -> AdminUserResponse:
    return AdminUserResponse.model_validate(get_user(db, user_id))


@router.post(
    "/users/{user_id}/credits",
    response_model=CreditTransactionResponse,
    status_code=201,
    dependencies=[Depends(limit_create)],
)
def adjust(
    user_id: UUID,
    body: AdjustCreditsRequest,
    admin: User = Depends(current_admin),
    db: Session = Depends(get_db),
    idempotency_key: str = Header(min_length=8, max_length=128),
) -> CreditTransactionResponse:
    entry = adjust_credits(db, admin.id, user_id, body.amount, body.reason, idempotency_key)
    return CreditTransactionResponse.model_validate(entry)


@router.get("/users/{user_id}/credits/transactions", response_model=CreditTransactionPage)
def user_transactions(
    user_id: UUID,
    db: Session = Depends(get_db),
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = Query(None, min_length=1),
) -> CreditTransactionPage:
    get_user(db, user_id)
    entries, next_cursor = list_transactions(db, user_id, limit, cursor)
    return CreditTransactionPage(items=entries, next_cursor=next_cursor)


@router.get("/jobs", response_model=JobPage)
def jobs(
    db: Session = Depends(get_db),
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = Query(None, min_length=1),
    user_id: UUID | None = None,
    status: str | None = Query(None, pattern="^(queued|processing|completed|failed|cancelled)$"),
) -> JobPage:
    rows, next_cursor = list_jobs(db, limit, cursor, user_id, status)
    return JobPage(items=[public_job(job) for job in rows], next_cursor=next_cursor)


@router.get("/jobs/{job_id}", response_model=JobResponse)
def job(job_id: UUID, db: Session = Depends(get_db)) -> JobResponse:
    return public_job(get_job(db, job_id))


@router.post("/jobs/{job_id}/cancel", response_model=JobResponse)
def cancel_job(job_id: UUID, db: Session = Depends(get_db)) -> JobResponse:
    job = admin_cancel_job(db, job_id)
    if job.provider_job_id:
        try:
            asyncio.run(get_provider(job.provider).cancel(job.provider_job_id))
        except Exception:
            logger.warning("Provider cancellation failed for job %s", job.id)
    return public_job(job)
