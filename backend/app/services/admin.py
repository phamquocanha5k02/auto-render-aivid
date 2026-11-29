from uuid import UUID

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.errors import api_error
from app.models import Job, User
from app.services.pagination import decode_cursor, encode_cursor


def get_user(db: Session, user_id: UUID) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise api_error(404, "not_found", "Không tìm thấy tài nguyên.")
    return user


def get_job(db: Session, job_id: UUID) -> Job:
    job = db.get(Job, job_id)
    if job is None:
        raise api_error(404, "not_found", "Không tìm thấy tài nguyên.")
    return job


def list_users(db: Session, limit: int, cursor: str | None) -> tuple[list[User], str | None]:
    stmt = select(User)
    if cursor:
        created_at, user_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(User.created_at < created_at, and_(User.created_at == created_at, User.id < user_id))
        )
    users = list(db.scalars(stmt.order_by(User.created_at.desc(), User.id.desc()).limit(limit + 1)))
    next_cursor = (
        encode_cursor(users[limit - 1].created_at, users[limit - 1].id)
        if len(users) > limit
        else None
    )
    return users[:limit], next_cursor


def list_jobs(
    db: Session, limit: int, cursor: str | None, user_id: UUID | None, status: str | None
) -> tuple[list[Job], str | None]:
    stmt = select(Job)
    if user_id is not None:
        stmt = stmt.where(Job.user_id == user_id)
    if status is not None:
        stmt = stmt.where(Job.status == status)
    if cursor:
        created_at, job_id = decode_cursor(cursor)
        stmt = stmt.where(
            or_(Job.created_at < created_at, and_(Job.created_at == created_at, Job.id < job_id))
        )
    jobs = list(db.scalars(stmt.order_by(Job.created_at.desc(), Job.id.desc()).limit(limit + 1)))
    next_cursor = (
        encode_cursor(jobs[limit - 1].created_at, jobs[limit - 1].id)
        if len(jobs) > limit
        else None
    )
    return jobs[:limit], next_cursor
