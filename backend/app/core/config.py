from functools import lru_cache
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "Tecton Turf API"
    APP_VERSION: str = "0.1.0"
    APP_ENV: Literal["development", "staging", "production", "test"] = "development"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"

    BACKEND_CORS_ORIGINS: str | list[str] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )
    BACKEND_CORS_ORIGIN_REGEX: str = ""

    # PostgreSQL URL is required in real environments; safe non-secret local example fallback for config boot
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/tecton_turf"

    # Admin auth configuration
    ADMIN_JWT_SECRET: str = "dev-placeholder-change-before-production"
    ADMIN_JWT_ALGORITHM: str = "HS256"
    ADMIN_JWT_EXPIRE_MINUTES: int = 480
    ADMIN_COOKIE_NAME: str = "tecton_admin_session"
    ADMIN_COOKIE_SAMESITE: Literal["lax", "strict", "none"] | None = None

    @property
    def effective_cookie_samesite(self) -> Literal["lax", "strict", "none"]:
        """Use SameSite=None over HTTPS in production for cross-domain frontends."""
        if self.ADMIN_COOKIE_SAMESITE is not None:
            return self.ADMIN_COOKIE_SAMESITE
        return "none" if self.APP_ENV == "production" else "lax"

    # Booking policy defaults
    APP_TIMEZONE: str = "Asia/Kolkata"
    DEFAULT_SLOT_DURATION_MINUTES: int = 60
    DEFAULT_TEMP_LOCK_MINUTES: int = 10
    DEFAULT_CANCELLATION_CUTOFF_HOURS: int = 2
    DEFAULT_HOURLY_RATE_INR: int = 1000
    DEFAULT_ADVANCE_PERCENT: int = 20

    # UPI advance payment settings (set UPI_ID here or via UPI_ID env var)
    UPI_ID: str = "8985275276@sbi"
    UPI_PAYEE_NAME: str = "Tecton Turf"

    # Automated admin email notifications via Resend HTTP API
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "Tecton Turf <noreply@turf.thetectongroup.com>"
    ADMIN_NOTIFICATION_EMAILS: str = ""
    FRONTEND_PUBLIC_URL: str = "https://turf.thetectongroup.com"

    # Rate limiting defaults (requests per window_seconds)
    PUBLIC_LOOKUP_RATE_LIMIT: int = 20
    PUBLIC_LOCK_RATE_LIMIT: int = 30
    ADMIN_LOGIN_RATE_LIMIT: int = 15
    RATE_LIMIT_WINDOW_SECONDS: int = 60

    def validate_production_safety(self) -> None:
        """Fail fast if unsafe defaults are used in production."""
        if self.APP_ENV != "production":
            return
        if self.DEBUG:
            raise ValueError("DEBUG must be false when APP_ENV=production.")
        if (
            self.ADMIN_JWT_SECRET == "dev-placeholder-change-before-production"
            or len(self.ADMIN_JWT_SECRET) < 32
        ):
            raise ValueError(
                "ADMIN_JWT_SECRET must be a strong random secret (>= 32 chars) in production."
            )
        if "CHANGE_ME" in self.DATABASE_URL:
            raise ValueError("DATABASE_URL contains placeholder credentials.")

    # Future-ready extension points (not active in Sprint 1)
    FUTURE_AUTH_PROVIDER: str = "none"
    FUTURE_PAYMENT_PROVIDER: str = "none"
    SMS_PROVIDER: str = "none"
    WHATSAPP_PROVIDER: str = "none"
    GOOGLE_MAPS_API_KEY: str = ""

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: object) -> list[str]:
        if isinstance(value, str):
            return [origin.strip().rstrip("/") for origin in value.split(",") if origin.strip().rstrip("/")]
        if isinstance(value, list):
            return [str(origin).strip().rstrip("/") for origin in value if str(origin).strip().rstrip("/")]
        return []


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()


settings = get_settings()

