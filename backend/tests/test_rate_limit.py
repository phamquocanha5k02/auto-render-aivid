import pytest
from fastapi import HTTPException

from app.rate_limit import check_limit


class FakeRedis:
    def __init__(self):
        self.counts = {}

    def incr(self, key: str) -> int:
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key]

    def expire(self, key: str, seconds: int) -> None:
        pass

    def ttl(self, key: str) -> int:
        return 30


def test_limit_returns_429_and_retry_after_on_excess():
    redis = FakeRedis()
    check_limit(redis, "auth:127.0.0.1", 2, 60)
    check_limit(redis, "auth:127.0.0.1", 2, 60)
    with pytest.raises(HTTPException) as caught:
        check_limit(redis, "auth:127.0.0.1", 2, 60)
    assert caught.value.status_code == 429
    assert caught.value.detail["code"] == "rate_limited"
    assert caught.value.headers == {"Retry-After": "30"}
