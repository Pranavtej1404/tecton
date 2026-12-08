import time
import uuid
from collections import defaultdict, deque
from threading import Lock

from fastapi import Cookie, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import decode_admin_access_token
from app.models.admin_user import AdminUser


class SlidingWindowRateLimiter:
    """Thread-safe in-memory rate limiter for sensitive endpoints."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, max_requests: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            dq = self._hits[key]
            while dq and dq[0] <= cutoff:
                dq.popleft()
            if len(dq) >= max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail={
                        "detail": "Too many requests. Please wait a moment and try again.",
                        "code": "RATE_LIMITED",
                    },
                )
            dq.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def rate_limit_public_lookup(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(
        f"public_lookup:{client_ip}",
        settings.PUBLIC_LOOKUP_RATE_LIMIT,
        settings.RATE_LIMIT_WINDOW_SECONDS,
    )


def rate_limit_public_lock(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(
        f"public_lock:{client_ip}",
        settings.PUBLIC_LOCK_RATE_LIMIT,
        settings.RATE_LIMIT_WINDOW_SECONDS,
    )


def rate_limit_admin_login(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(
        f"admin_login:{client_ip}",
        settings.ADMIN_LOGIN_RATE_LIMIT,
        settings.RATE_LIMIT_WINDOW_SECONDS,
    )


def get_current_admin(
    db: Session = Depends(get_db),
    authorization: str | None = Header(default=None),
    session_cookie: str | None = Cookie(default=None, alias=settings.ADMIN_COOKIE_NAME),
) -> AdminUser:
    """Authenticate admin via HTTP-only session cookie or Bearer token."""
    token: str | None = None
    if session_cookie:
        token = session_cookie
    elif authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Admin authentication required.", "code": "UNAUTHORIZED"},
        )

    payload = decode_admin_access_token(token)
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Session expired or invalid.", "code": "INVALID_SESSION"},
        )

    try:
        admin_uuid = uuid.UUID(str(payload["sub"]))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Invalid session token.", "code": "INVALID_SESSION"},
        ) from exc

    admin = db.get(AdminUser, admin_uuid)
    if admin is None or not admin.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"detail": "Admin account unavailable.", "code": "UNAUTHORIZED"},
        )

    return admin
