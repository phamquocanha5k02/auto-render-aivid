from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)


class RegisterRequest(StrictModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class LoginRequest(StrictModel):
    email: EmailStr
    password: str


class UserResponse(StrictModel):
    id: UUID
    email: EmailStr
    role: Literal["user", "admin"]
    created_at: datetime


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
    expires_at: datetime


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
    output_url_expires_at: datetime | None
    error_code: str | None
    created_at: datetime
    updated_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class JobPage(StrictModel):
    items: list[JobResponse]
    next_cursor: str | None
