from functools import lru_cache

from fastapi import Depends, Request
from redis import Redis

from app.auth import current_user
from app.config import get_settings
from app.errors import api_error
from app.models import User


@lru_cache
def redis_client() -> Redis:
    return Redis.from_url(get_settings().redis_url, decode_responses=True)


def check_limit(client: Redis, key: str, maximum: int, seconds: int) -> None:
    count = client.incr(key)
    if count == 1 or client.ttl(key) < 0:
        client.expire(key, seconds)
    if count > maximum:
        retry_after = max(1, client.ttl(key))
        raise api_error(429, "rate_limited", "Thử lại sau.", {"Retry-After": str(retry_after)})


def limit_auth(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    check_limit(redis_client(), f"auth:{ip}", 20, 60)


def limit_upload(user: User = Depends(current_user)) -> None:
    check_limit(redis_client(), f"upload:{user.id}", 30, 60)


def limit_create(user: User = Depends(current_user)) -> None:
    check_limit(redis_client(), f"create:{user.id}", 10, 60)


def limit_read(user: User = Depends(current_user)) -> None:
    check_limit(redis_client(), f"read:{user.id}", 120, 60)


def limit_events(user: User = Depends(current_user)) -> None:
    check_limit(redis_client(), f"events:{user.id}", 30, 60)
