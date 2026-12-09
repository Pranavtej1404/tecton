from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin, rate_limit_admin_login
from app.core.config import settings
from app.core.database import get_db
from app.core.security import create_admin_access_token
from app.models.admin_user import AdminUser
from app.schemas.admin import AdminLoginRequest, AdminLoginResponse, AdminUserResponse
from app.services.admin_service import authenticate_admin

router = APIRouter(prefix="/admin/auth", tags=["Admin Auth"])


@router.post(
    "/login",
    response_model=AdminLoginResponse,
    dependencies=[Depends(rate_limit_admin_login)],
)
def admin_login(
    payload: AdminLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> AdminLoginResponse:
    """Authenticate an admin user and issue an HTTP-only signed session cookie."""
    admin = authenticate_admin(db, payload.identifier, payload.password)
    token, expires_at = create_admin_access_token(str(admin.id), admin.username)

    response.set_cookie(
        key=settings.ADMIN_COOKIE_NAME,
        value=token,
        httponly=True,
        secure=settings.APP_ENV == "production",
        samesite=settings.effective_cookie_samesite,
        max_age=settings.ADMIN_JWT_EXPIRE_MINUTES * 60,
        path="/",
    )

    return AdminLoginResponse(
        admin=AdminUserResponse(
            id=str(admin.id),
            username=admin.username,
            email=admin.email,
            full_name=admin.full_name,
            is_active=admin.is_active,
        ),
        expires_at=expires_at,
        access_token=token,
        token_type="bearer",
    )


@router.post("/logout", status_code=status.HTTP_200_OK)
def admin_logout(response: Response) -> dict[str, str]:
    """Clear the admin session cookie."""
    response.delete_cookie(
        key=settings.ADMIN_COOKIE_NAME,
        path="/",
        httponly=True,
        secure=settings.APP_ENV == "production",
        samesite=settings.effective_cookie_samesite,
    )
    return {"status": "logged_out"}


@router.get("/me", response_model=AdminUserResponse)
def get_admin_me(current_admin: AdminUser = Depends(get_current_admin)) -> AdminUserResponse:
    """Return currently authenticated admin profile."""
    return AdminUserResponse(
        id=str(current_admin.id),
        username=current_admin.username,
        email=current_admin.email,
        full_name=current_admin.full_name,
        is_active=current_admin.is_active,
    )
