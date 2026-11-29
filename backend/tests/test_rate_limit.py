import pytest
from fastapi import HTTPException

from app.rate_limit import check_limit


class FakeRedis:
    def __init__(self):
        self.counts: dict[str, int] = {}
        self.ttls: dict[str, int] = {}

    def incr(self, key: str) -> int:
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key]

    def expire(self, key: str, seconds: int) -> None:
        self.ttls[key] = seconds

    def persist(self, key: str) -> None:
        self.ttls[key] = -1

    def ttl(self, key: str) -> int:
        return self.ttls.get(key, -2)


def test_limit_returns_429_and_retry_after_on_excess():
    redis = FakeRedis()
    redis.ttls["auth:127.0.0.1"] = 30
    check_limit(redis, "auth:127.0.0.1", 2, 30)
    check_limit(redis, "auth:127.0.0.1", 2, 30)
    with pytest.raises(HTTPException) as caught:
        check_limit(redis, "auth:127.0.0.1", 2, 30)
    assert caught.value.status_code == 429
    assert caught.value.detail["code"] == "rate_limited"
    assert caught.value.headers == {"Retry-After": "30"}


def test_limit_repairs_a_counter_without_expiry():
    redis = FakeRedis()
    check_limit(redis, "create:user-1", 2, 60)
    redis.persist("create:user-1")
    assert redis.ttl("create:user-1") == -1
    check_limit(redis, "create:user-1", 2, 60)
    assert redis.ttl("create:user-1") == 60
