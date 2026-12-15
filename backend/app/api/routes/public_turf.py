from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.schemas.public import PublicDiscountItem, PublicTurfResponse
from app.services.discount_service import format_discount_time_window, list_public_active_discounts
from app.services.settings_service import get_or_create_app_settings

router = APIRouter(prefix="/public/turf", tags=["Public Turf"])


@router.get("", response_model=PublicTurfResponse)
def get_public_turf_info(db: Session = Depends(get_db)) -> PublicTurfResponse:
    """Return public turf configuration, operating hours, and placeholder-safe venue metadata."""
    cfg = get_or_create_app_settings(db)
    active_discounts = list_public_active_discounts(db)
    return PublicTurfResponse(
        turf_name=cfg.turf_name,
        venue_address=cfg.venue_address,
        contact_number=cfg.contact_number,
        opening_time=cfg.opening_time,
        closing_time=cfg.closing_time,
        operating_days=list(cfg.operating_days),
        slot_duration_minutes=cfg.slot_duration_minutes,
        temp_lock_minutes=cfg.temp_lock_minutes,
        cancellation_cutoff_hours=cfg.cancellation_cutoff_hours,
        hourly_rate_inr=cfg.hourly_rate_inr,
        advance_percent=cfg.advance_percent,
        upi_payment_enabled=bool(settings.UPI_ID.strip() and cfg.hourly_rate_inr > 0 and cfg.advance_percent > 0),
        active_discounts=[
            PublicDiscountItem(
                id=str(d.id),
                name=d.name,
                discount_percent=d.discount_percent,
                start_date=d.start_date,
                end_date=d.end_date,
                start_hour=d.start_hour,
                end_hour=d.end_hour,
                time_window_label=format_discount_time_window(d.start_hour, d.end_hour),
            )
            for d in active_discounts
        ],
        surface_spec=cfg.surface_spec,
        turf_dimensions=cfg.turf_dimensions,
        facility_notes=dict(cfg.facility_notes),
        timezone=settings.APP_TIMEZONE,
    )
