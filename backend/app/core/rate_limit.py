import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import Request

from app.core.exceptions import RateLimitError

class SlidingWindowRateLimiter:

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()
        self.enabled: bool = True

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        if not self.enabled:
            return
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_requests:
                raise RateLimitError(
                    "Забагато запитів. Повторіть спробу трохи пізніше.",
                    details={"retry_after_seconds": window_seconds},
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

rate_limiter = SlidingWindowRateLimiter()

def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"

def rate_limit_auth(scope: str, max_requests: int = 10, window_seconds: int = 60):
    async def _dependency(request: Request) -> None:
        ip = client_ip(request)
        rate_limiter.check(f"{scope}:{ip}", max_requests=max_requests, window_seconds=window_seconds)

    return _dependency
