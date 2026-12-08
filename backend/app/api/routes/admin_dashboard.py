from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.core.database import get_db
from app.models.admin_user import AdminUser
from app.schemas.admin import AdminDashboardResponse
from app.services.admin_service import get_dashboard_summary

router = APIRouter(prefix="/admin/dashboard", tags=["Admin Dashboard"])


@router.get("", response_model=AdminDashboardResponse)
def fetch_admin_dashboard(
    _admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminDashboardResponse:
    """Return live operational overview metrics, today's schedule, and recent audit activity."""
    return get_dashboard_summary(db)
