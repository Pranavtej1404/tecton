from fastapi import APIRouter, Depends, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.schemas.health import DatabaseHealthResponse, HealthResponse
from app.services.health_service import get_database_health, get_service_health

router = APIRouter(prefix="/health", tags=["Health"])


@router.get("", response_model=HealthResponse, status_code=status.HTTP_200_OK)
def health_check() -> HealthResponse:
    """Verify FastAPI service liveness."""
    return get_service_health(settings)


@router.get(
    "/db",
    response_model=DatabaseHealthResponse,
    responses={
        status.HTTP_503_SERVICE_UNAVAILABLE: {"model": DatabaseHealthResponse},
    },
)
def database_health_check(db: Session = Depends(get_db)) -> DatabaseHealthResponse | JSONResponse:
    """Verify actual PostgreSQL connectivity."""
    ok, payload = get_database_health(db)
    if not ok:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=payload.model_dump(),
        )
    return payload

