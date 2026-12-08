from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from jwt import InvalidTokenError

from app.core.config import settings

_password_hasher = PasswordHasher()


def hash_password(plain_password: str) -> str:
    """Hash a password using Argon2id."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plain password against an Argon2 hash."""
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def create_admin_access_token(admin_id: str, username: str) -> tuple[str, datetime]:
    """Create a signed HS256 JWT for an authenticated admin user."""
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=settings.ADMIN_JWT_EXPIRE_MINUTES)
    payload: dict[str, Any] = {
        "sub": admin_id,
        "username": username,
        "role": "admin",
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    token = jwt.encode(
        payload,
        settings.ADMIN_JWT_SECRET,
        algorithm=settings.ADMIN_JWT_ALGORITHM,
    )
    return token, expires_at


def decode_admin_access_token(token: str) -> dict[str, Any] | None:
    """Validate and decode an admin JWT; returns None on expiry or tampering."""
    try:
        payload = jwt.decode(
            token,
            settings.ADMIN_JWT_SECRET,
            algorithms=[settings.ADMIN_JWT_ALGORITHM],
        )
        if payload.get("role") != "admin" or not payload.get("sub"):
            return None
        return payload
    except InvalidTokenError:
        return None
