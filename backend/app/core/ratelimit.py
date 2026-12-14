"""Tiny in-process sliding-window rate limiter (P9 hardening).

No external dependency: hits are kept per key in memory. Limits are generous
enough for legitimate use (and the test suite) while still throttling abuse
on login / register / forgot-password / QR marking / public verify.
"""
import threading
import time

from fastapi import HTTPException, Request

_hits: dict[str, list[float]] = {}
_lock = threading.Lock()


def client_ip(request: Request) -> str:
    if request.client and request.client.host:
        return request.client.host
    forwarded = request.headers.get("x-forwarded-for", "")
    return forwarded.split(",")[0].strip() or "unknown"


def check_rate(key: str, limit: int, window_seconds: int = 60) -> None:
    now = time.time()
    with _lock:
        hits = [t for t in _hits.get(key, []) if now - t < window_seconds]
        if len(hits) >= limit:
            raise HTTPException(429, "Too many requests, try again shortly")
        hits.append(now)
        _hits[key] = hits


def rate_limited(request: Request, bucket: str, limit: int, identity: str = "") -> None:
    """Throttle by `bucket:<identity-or-ip>` (identity preferred when given)."""
    key = f"{bucket}:{identity or client_ip(request)}"
    check_rate(key, limit)
