from uuid import uuid4

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth import current_user
from app.db import get_db
from app.models import UploadIntent, User
from app.rate_limit import limit_upload
from app.schemas import PresignImageRequest, PresignImageResponse
from app.storage import Storage

router = APIRouter(prefix="/uploads", tags=["Uploads"])


@router.post(
    "/images/presign",
    response_model=PresignImageResponse,
    status_code=201,
    dependencies=[Depends(limit_upload)],
)
def presign_image(
    body: PresignImageRequest, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> PresignImageResponse:
    suffix = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[body.content_type]
    key = f"users/{user.id}/images/{uuid4()}.{suffix}"
    url, expires_at = Storage().presign_upload(key, body.content_type)
    db.add(
        UploadIntent(
            object_key=key,
            user_id=user.id,
            content_type=body.content_type,
            size_bytes=body.size_bytes,
        )
    )
    db.commit()
    return PresignImageResponse(
        upload_url=url,
        headers={"Content-Type": body.content_type},
        object_key=key,
        expires_at=expires_at,
    )
