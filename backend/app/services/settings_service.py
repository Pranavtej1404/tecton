from sqlalchemy.orm import Session

from app.core.config import settings as env_settings
from app.models.app_settings import AppSettings, default_facility_notes, default_operating_days
from app.schemas.admin import AdminSettingsUpdateRequest
from app.services.audit_service import record_audit_log
from app.utils.time import parse_hhmm_hour


def get_or_create_app_settings(db: Session) -> AppSettings:
    """Return singleton AppSettings row (id=1), initializing defaults if absent."""
    row = db.get(AppSettings, 1)
    if row is None:
        row = AppSettings(
            id=1,
            turf_name="Tecton Turf",
            venue_address="[Venue Address Placeholder — Configure in Admin Settings]",
            contact_number="[Editable Contact Number]",
            opening_time="06:00",
            closing_time="23:00",
            operating_days=default_operating_days(),
            slot_duration_minutes=env_settings.DEFAULT_SLOT_DURATION_MINUTES,
            temp_lock_minutes=env_settings.DEFAULT_TEMP_LOCK_MINUTES,
            cancellation_cutoff_hours=env_settings.DEFAULT_CANCELLATION_CUTOFF_HOURS,
            surface_spec="[Editable Surface Spec]",
            turf_dimensions="[Editable Length × Width]",
            facility_notes=default_facility_notes(),
        )
        db.add(row)
        db.flush()
        db.commit()
        db.refresh(row)
    return row


def update_app_settings(
    db: Session,
    payload: AdminSettingsUpdateRequest,
    *,
    admin_id: str,
) -> AppSettings:
    open_hour = parse_hhmm_hour(payload.opening_time)
    close_hour = parse_hhmm_hour(payload.closing_time)
    if close_hour <= open_hour:
        raise ValueError("Closing time must be later than opening time.")

    row = get_or_create_app_settings(db)
    row.turf_name = payload.turf_name.strip()
    row.venue_address = (
        payload.venue_address.strip()
        or "[Venue Address Placeholder — Configure in Admin Settings]"
    )
    row.contact_number = payload.contact_number.strip() or "[Editable Contact Number]"
    row.opening_time = payload.opening_time
    row.closing_time = payload.closing_time
    row.operating_days = list(dict.fromkeys(payload.operating_days))
    row.slot_duration_minutes = 60  # Fixed in v1
    row.temp_lock_minutes = payload.temp_lock_minutes
    row.cancellation_cutoff_hours = payload.cancellation_cutoff_hours
    if payload.surface_spec is not None:
        row.surface_spec = payload.surface_spec.strip() or "[Editable Surface Spec]"
    if payload.turf_dimensions is not None:
        row.turf_dimensions = payload.turf_dimensions.strip() or "[Editable Length × Width]"
    if payload.facility_notes is not None:
        row.facility_notes = payload.facility_notes

    record_audit_log(
        db,
        actor_type="admin",
        actor_id=admin_id,
        action="settings_update",
        entity_type="app_settings",
        entity_id="1",
        metadata={
            "opening_time": row.opening_time,
            "closing_time": row.closing_time,
            "operating_days": row.operating_days,
            "temp_lock_minutes": row.temp_lock_minutes,
            "cancellation_cutoff_hours": row.cancellation_cutoff_hours,
        },
    )
    db.commit()
    db.refresh(row)
    return row
