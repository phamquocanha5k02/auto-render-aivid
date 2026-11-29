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
    admin_emails: str = ""
    prompt_blocklist: str = "child sexual abuse,child pornography"
    cors_origin: str = "http://localhost:3000"


@lru_cache
def get_settings() -> Settings:
    return Settings()
