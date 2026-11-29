from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import User
from app.rate_limit import limit_events
from app.realtime import stream_job_events
from app.services.jobs import owned_job

router = APIRouter(prefix="/jobs", tags=["Realtime"])


@router.get("/{job_id}/events", dependencies=[Depends(limit_events)])
def events(
    job_id: UUID, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> StreamingResponse:
    # Complete all JSON error checks before returning StreamingResponse.
    owned_job(db, user.id, job_id)
    return StreamingResponse(
        stream_job_events(job_id, user.id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
