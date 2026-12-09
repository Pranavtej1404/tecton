from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError, ProgrammingError

from app.api.router import api_router
from app.core.config import settings
from app.core.database import engine
from app.utils.responses import http_exception_handler


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Validate runtime safety on startup and dispose DB pool on shutdown."""
    settings.validate_production_safety()
    yield
    engine.dispose()


async def database_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
    """Return 503 when PostgreSQL is unreachable or migrations have not been applied."""
    return JSONResponse(
        status_code=503,
        content={
            "detail": "Database unavailable. Ensure PostgreSQL is running and migrations (alembic upgrade head) are applied.",
            "code": "DATABASE_UNAVAILABLE",
        },
    )


async def unhandled_exception_handler(_request: Request, _exc: Exception) -> JSONResponse:
    """Return a safe generic 500 payload without leaking stack traces."""
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred.", "code": "INTERNAL_ERROR"},
    )


def create_app() -> FastAPI:
    """FastAPI application factory."""
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        debug=settings.DEBUG if settings.APP_ENV != "production" else False,
        docs_url="/docs" if settings.APP_ENV != "production" else None,
        redoc_url="/redoc" if settings.APP_ENV != "production" else None,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.BACKEND_CORS_ORIGINS,
        allow_origin_regex=settings.BACKEND_CORS_ORIGIN_REGEX or None,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next) -> Response:
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if request.url.path.startswith(f"{settings.API_V1_PREFIX}/admin"):
            response.headers.setdefault("Cache-Control", "no-store")
        return response

    app.add_exception_handler(HTTPException, http_exception_handler)
    app.add_exception_handler(OperationalError, database_exception_handler)
    app.add_exception_handler(ProgrammingError, database_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)
    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    @app.get("/", include_in_schema=False)
    def root() -> dict[str, str]:
        return {
            "status": "ok",
            "service": settings.APP_NAME,
            "api_prefix": settings.API_V1_PREFIX,
        }

    return app


app = create_app()
