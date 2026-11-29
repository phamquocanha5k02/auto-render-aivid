import asyncio
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import User
from app.providers.factory import get_provider
from app.rate_limit import limit_create, limit_read
from app.schemas import CreateJobRequest, JobPage, JobResponse
from app.services.jobs import cancel_job, create_job, list_jobs, owned_job, public_job, retry_job
from app.worker import run_job

router = APIRouter(prefix="/jobs", tags=["Jobs"])
logger = logging.getLogger(__name__)


@router.post("", response_model=JobResponse, status_code=201, dependencies=[Depends(limit_create)])
def create(
    body: CreateJobRequest,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    idempotency_key: str = Header(min_length=8, max_length=128),
) -> JobResponse:
    job, created = create_job(db, user.id, body, idempotency_key)
    if created:
        run_job.delay(str(job.id))
    return public_job(job)


@router.get("", response_model=JobPage, dependencies=[Depends(limit_read)])
def listing(
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = Query(None, min_length=1),
    status: str | None = Query(None, pattern="^(queued|processing|completed|failed|cancelled)$"),
) -> JobPage:
    items, next_cursor = list_jobs(db, user.id, limit, cursor, status)
    return JobPage(items=[public_job(job) for job in items], next_cursor=next_cursor)


@router.get("/{job_id}", response_model=JobResponse, dependencies=[Depends(limit_read)])
def get(
    job_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> JobResponse:
    return public_job(owned_job(db, user.id, job_id))


@router.post("/{job_id}/cancel", response_model=JobResponse, dependencies=[Depends(limit_create)])
def cancel(
    job_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> JobResponse:
    job = cancel_job(db, user.id, job_id)
    if job.provider_job_id:
        try:
            asyncio.run(get_provider(job.provider).cancel(job.provider_job_id))
        except Exception:
            logger.warning("Provider cancellation failed for job %s", job.id)
    return public_job(job)


@router.post(
    "/{job_id}/retry",
    response_model=JobResponse,
    status_code=201,
    dependencies=[Depends(limit_create)],
)
def retry(
    job_id: UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    idempotency_key: str = Header(min_length=8, max_length=128),
) -> JobResponse:
    job, created = retry_job(db, user.id, job_id, idempotency_key)
    if created:
        run_job.delay(str(job.id))
    return public_job(job)
