import time
from collections import defaultdict, deque
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware


class SimpleRateLimitMiddleware(BaseHTTPMiddleware):
    """Lightweight in-memory sliding-window rate limiter (no external dependency)."""

    def __init__(self, app, max_requests: int = 60, window_seconds: int = 60):
        super().__init__(app)
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if path in ("/health", "/docs", "/openapi.json", "/redoc") or request.method == "OPTIONS":
            return await call_next(request)

        # Stricter cap for AI and voice endpoints
        limit = 20 if path.startswith(("/api/voice/", "/api/agents/")) else self.max_requests
        client_ip = request.client.host if request.client else "unknown"
        key = f"{client_ip}:{'ai' if limit == 20 else 'std'}"
        now = time.monotonic()

        bucket = self._hits[key]
        while bucket and now - bucket[0] > self.window_seconds:
            bucket.popleft()

        if len(bucket) >= limit:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please wait a moment and try again."},
            )

        bucket.append(now)
        return await call_next(request)
