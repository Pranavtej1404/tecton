from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.database import verify_database_connection
from app.schemas.health import DatabaseHealthResponse, HealthResponse


def get_service_health(settings: Settings) -> HealthResponse:
    """Return basic application liveness payload."""
    return HealthResponse(
        status="ok",
        service=settings.APP_NAME,
        environment=settings.APP_ENV,
        version=settings.APP_VERSION,
    )


def get_database_health(db: Session) -> tuple[bool, DatabaseHealthResponse]:
    """Verify PostgreSQL connectivity and return structured status."""
    connected, error_detail = verify_database_connection(db)
    if connected:
        return True, DatabaseHealthResponse(
            status="ok",
            database="postgresql",
            detail="Database connection verified.",
        )

    return False, DatabaseHealthResponse(
        status="unavailable",
        database="postgresql",
        detail=f"Database unreachable ({error_detail or 'connection failed'}).",
    )

