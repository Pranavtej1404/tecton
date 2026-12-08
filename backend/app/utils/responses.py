from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse


def error_payload(detail: str, code: str) -> dict[str, str]:
    """Build a consistent JSON error payload."""
    return {"detail": detail, "code": code}


async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    """Ensure HTTPException errors carry a consistent JSON structure."""
    if isinstance(exc.detail, dict):
        content = exc.detail
    else:
        content = {"detail": str(exc.detail), "code": "HTTP_ERROR"}
    return JSONResponse(status_code=exc.status_code, content=content)

