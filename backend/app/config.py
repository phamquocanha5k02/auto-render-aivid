from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://studio:studio-dev-password@postgres:5432/studio"
    redis_url: str = "redis://redis:6379/0"
    jwt_secret: str = "development-only-change-me-at-least-32-chars"
    jwt_ttl_seconds: int = 3600
    video_provider: str = "mock"
    minio_endpoint: str = "minio:9000"
    minio_public_endpoint: str = "localhost:9000"
    minio_access_key: str = "studio"
    minio_secret_key: str = "studio-dev-password"
    minio_bucket: str = "studio-private"
    minio_secure: bool = False
    initial_credits: int = 5
    job_credit_cost: int = 1
    max_concurrent_jobs: int = 2
    job_timeout_seconds: int = 600
    worker_poll_seconds: int = 2
    admin_emails: str = ""
    prompt_blocklist: str = "child sexual abuse,child pornography"
    cors_origin: str = "http://localhost:3000"
    fal_key: str = ""
    fal_api_base_url: str = "https://queue.fal.run"
    fal_t2v_model: str = "fal-ai/wan-t2v"
    fal_i2v_model: str = "fal-ai/wan-i2v"
    fal_http_timeout_seconds: float = 30.0
    fal_max_video_bytes: int = 209_715_200


@lru_cache
def get_settings() -> Settings:
    return Settings()
