import base64
import binascii
from datetime import UTC, datetime
from uuid import UUID

from app.errors import api_error


def encode_cursor(created_at: datetime, row_id: UUID) -> str:
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=UTC)
    raw = f"{created_at.isoformat()}|{row_id}".encode()
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def decode_cursor(cursor: str) -> tuple[datetime, UUID]:
    try:
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)).decode()
        timestamp, row_id = raw.split("|", 1)
        stamp = datetime.fromisoformat(timestamp)
        if stamp.tzinfo is None:
            raise ValueError
        return stamp.astimezone(UTC), UUID(row_id)
    except (ValueError, UnicodeError, binascii.Error):
        raise api_error(422, "validation_error", "Cursor không hợp lệ.") from None
