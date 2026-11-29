from datetime import UTC, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    StrictInt,
    field_validator,
)


def _ensure_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


UtcDatetime = Annotated[
    datetime,
    AfterValidator(_ensure_utc),
    PlainSerializer(
        lambda dt: dt.isoformat().replace("+00:00", "Z"), return_type=str, when_used="json"
    ),
]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)


class RegisterRequest(StrictModel):
    email: EmailStr = Field(max_length=320)
    password: str = Field(min_length=12, max_length=128)


class LoginRequest(StrictModel):
    email: EmailStr = Field(max_length=320)
    password: str


class UserResponse(StrictModel):
    id: UUID
    email: EmailStr
    role: Literal["user", "admin"]
    created_at: UtcDatetime


class TokenResponse(StrictModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int


class PresignImageRequest(StrictModel):
    content_type: Literal["image/jpeg", "image/png", "image/webp"]
    size_bytes: int = Field(ge=1, le=10485760)


class PresignImageResponse(StrictModel):
    upload_url: str
    method: Literal["PUT"] = "PUT"
    headers: dict[str, str]
    object_key: str
    expires_at: UtcDatetime


class JobPrompt(StrictModel):
    prompt: str = Field(min_length=1, max_length=2000)

    @field_validator("prompt")
    @classmethod
    def reject_blank_prompt(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("prompt must contain visible text")
        return value


class TextJobRequest(JobPrompt):
    mode: Literal["text_to_video"]


class ImageJobRequest(JobPrompt):
    mode: Literal["image_to_video"]
    input_image_key: str = Field(min_length=1)


CreateJobRequest = Annotated[TextJobRequest | ImageJobRequest, Field(discriminator="mode")]


class JobResponse(StrictModel):
    id: UUID
    user_id: UUID
    source_job_id: UUID | None
    mode: Literal["text_to_video", "image_to_video"]
    prompt: str
    input_image_key: str | None
    status: Literal["queued", "processing", "completed", "failed", "cancelled"]
    progress: int
    version: int
    provider: Literal["mock", "fal", "local"]
    output_url: str | None
    output_url_expires_at: UtcDatetime | None
    error_code: str | None
    created_at: UtcDatetime
    updated_at: UtcDatetime
    started_at: UtcDatetime | None
    finished_at: UtcDatetime | None


class JobPage(StrictModel):
    items: list[JobResponse]
    next_cursor: str | None


class CreditBalance(StrictModel):
    balance: int = Field(ge=0)


class CreditTransactionResponse(StrictModel):
    id: UUID
    user_id: UUID
    job_id: UUID | None
    kind: Literal["reserve", "refund", "adjustment"]
    amount: int
    balance_after: int = Field(ge=0)
    actor_user_id: UUID | None
    reason: str | None
    created_at: UtcDatetime


class CreditTransactionPage(StrictModel):
    items: list[CreditTransactionResponse]
    next_cursor: str | None


class AdminUserResponse(StrictModel):
    id: UUID
    email: EmailStr
    role: Literal["user", "admin"]
    credits_balance: int = Field(ge=0)
    created_at: UtcDatetime


class UserPage(StrictModel):
    items: list[AdminUserResponse]
    next_cursor: str | None


class AdjustCreditsRequest(StrictModel):
    amount: StrictInt = Field(ge=-1_000_000, le=1_000_000)
    reason: str = Field(min_length=3, max_length=500)

    @field_validator("amount")
    @classmethod
    def nonzero_amount(cls, value: int) -> int:
        if value == 0:
            raise ValueError("amount must not be zero")
        return value

    @field_validator("reason")
    @classmethod
    def normalize_reason(cls, value: str) -> str:
        trimmed = value.strip()
        if len(trimmed) < 3:
            raise ValueError("reason must contain at least 3 non-whitespace characters")
        return trimmed
