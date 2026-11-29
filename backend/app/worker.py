import asyncio
from datetime import timedelta
from uuid import UUID

from celery import Celery
from sqlalchemy import select

from app.config import get_settings
from app.db import SessionLocal
from app.models import Job, UploadIntent, utc_now
from app.providers.base import VideoRequest
from app.providers.factory import get_provider
from app.realtime import publish_change
from app.services.credits import refund
from app.services.job_state import next_state
from app.storage import Storage

celery_app = Celery("studio", broker=get_settings().redis_url, backend=get_settings().redis_url)
celery_app.conf.beat_schedule = {
    "recover-jobs": {"task": "app.worker.recover_jobs", "schedule": 30.0}
}


@celery_app.task(name="app.worker.run_job")
def run_job(job_id: str) -> None:
    identifier = UUID(job_id)
    with SessionLocal() as db:
        job = db.scalar(select(Job).where(Job.id == identifier).with_for_update())
        if job is None or job.status not in ("queued", "processing"):
            return
        started = job.status == "queued"
        if job.status == "queued":
            job.progress = next_state("queued", "processing", job.progress, 1)
            job.status = "processing"
            job.started_at = utc_now()
            job.updated_at = utc_now()
            job.version += 1
        db.commit()
        if started:
            publish_change(job.id, job.version)
        request = VideoRequest(str(job.id), job.prompt, job.input_image_key)
        provider_name = job.provider
        external_id = job.provider_job_id
    try:
        storage = Storage()
        if request.input_image_key:
            with SessionLocal() as db:
                intent = db.get(UploadIntent, request.input_image_key)
                if (
                    intent is None
                    or intent.user_id != job.user_id
                    or not storage.verify_image(
                        intent.object_key, intent.content_type, intent.size_bytes
                    )
                ):
                    raise ValueError("input image unavailable")
        provider = get_provider(provider_name)
        if external_id is None:
            external_id = asyncio.run(provider.submit(request)).external_id
            with SessionLocal() as db:
                current = db.scalar(select(Job).where(Job.id == identifier).with_for_update())
                if current is None or current.status != "processing":
                    asyncio.run(provider.cancel(external_id))
                    return
                current.provider_job_id = external_id
                current.version += 1
                current.updated_at = utc_now()
                db.commit()
        result = asyncio.run(provider.poll(external_id))
        if result.status == "processing":
            with SessionLocal() as db:
                current = db.scalar(select(Job).where(Job.id == identifier).with_for_update())
                if current is None or current.status != "processing":
                    return
                if result.progress > current.progress:
                    current.progress = next_state(
                        "processing", "processing", current.progress, result.progress
                    )
                    current.version += 1
                    current.updated_at = utc_now()
                    db.commit()
                    publish_change(current.id, current.version)
            run_job.apply_async(args=[job_id], countdown=2)
            return
        if result.status != "completed" or not result.output_bytes:
            raise ValueError("provider render failed")
        output_key = f"users/{job.user_id}/videos/{job.id}.mp4"
        storage.save_video(output_key, result.output_bytes)
        with SessionLocal() as db:
            current = db.scalar(select(Job).where(Job.id == identifier).with_for_update())
            if current is None or current.status != "processing":
                return
            current.progress = next_state("processing", "completed", current.progress, 100)
            current.status = "completed"
            current.output_key = output_key
            current.version += 1
            current.updated_at = current.finished_at = utc_now()
            db.commit()
            publish_change(current.id, current.version)
    except Exception:
        with SessionLocal() as db:
            current = db.scalar(select(Job).where(Job.id == identifier).with_for_update())
            if current is None or current.status not in ("queued", "processing"):
                return
            current.status = "failed"
            current.error_code = "provider_unavailable"
            current.version += 1
            current.updated_at = current.finished_at = utc_now()
            refund(db, current)
            db.commit()
            publish_change(current.id, current.version)


@celery_app.task(name="app.worker.recover_jobs")
def recover_jobs() -> None:
    cutoff = utc_now() - timedelta(seconds=60)
    with SessionLocal() as db:
        ids = list(
            db.scalars(
                select(Job.id)
                .where(Job.status.in_(["queued", "processing"]), Job.updated_at < cutoff)
                .limit(100)
            )
        )
    for job_id in ids:
        run_job.delay(str(job_id))
