from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.core.database import get_db
from app.models.admin_user import AdminUser
from app.schemas.admin import AdminSettingsResponse, AdminSettingsUpdateRequest
from app.services.settings_service import get_or_create_app_settings, update_app_settings

router = APIRouter(prefix="/admin/settings", tags=["Admin Settings"])


@router.get("", response_model=AdminSettingsResponse)
def fetch_settings(
    _admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminSettingsResponse:
    cfg = get_or_create_app_settings(db)
    return AdminSettingsResponse(
        turf_name=cfg.turf_name,
        venue_address=cfg.venue_address,
        contact_number=cfg.contact_number,
        opening_time=cfg.opening_time,
        closing_time=cfg.closing_time,
        operating_days=list(cfg.operating_days),  # type: ignore[arg-type]
        slot_duration_minutes=60,
        temp_lock_minutes=cfg.temp_lock_minutes,
        cancellation_cutoff_hours=cfg.cancellation_cutoff_hours,
        surface_spec=cfg.surface_spec,
        turf_dimensions=cfg.turf_dimensions,
        facility_notes=dict(cfg.facility_notes),
        updated_at=cfg.updated_at,
    )


@router.put("", response_model=AdminSettingsResponse)
def save_settings(
    payload: AdminSettingsUpdateRequest,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminSettingsResponse:
    try:
        cfg = update_app_settings(db, payload, admin_id=str(admin.id))
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": str(exc), "code": "INVALID_SETTINGS"},
        ) from exc

    return AdminSettingsResponse(
        turf_name=cfg.turf_name,
        venue_address=cfg.venue_address,
        contact_number=cfg.contact_number,
        opening_time=cfg.opening_time,
        closing_time=cfg.closing_time,
        operating_days=list(cfg.operating_days),  # type: ignore[arg-type]
        slot_duration_minutes=60,
        temp_lock_minutes=cfg.temp_lock_minutes,
        cancellation_cutoff_hours=cfg.cancellation_cutoff_hours,
        surface_spec=cfg.surface_spec,
        turf_dimensions=cfg.turf_dimensions,
        facility_notes=dict(cfg.facility_notes),
        updated_at=cfg.updated_at,
    )
