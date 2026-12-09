from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.core.database import get_db
from app.models.admin_user import AdminUser
from app.schemas.admin import AdminBlockSlotsRequest, AdminCalendarResponse
from app.services.admin_service import block_admin_slots, unblock_admin_slots
from app.services.availability_service import get_admin_calendar

router = APIRouter(prefix="/admin/calendar", tags=["Admin Calendar"])


@router.get("", response_model=AdminCalendarResponse)
def fetch_calendar(
    target_date: date = Query(..., alias="date"),
    _admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminCalendarResponse:
    """Retrieve hourly slot calendar with booking details and block states."""
    return get_admin_calendar(db, target_date)


@router.post("/block")
def block_slots(
    payload: AdminBlockSlotsRequest,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Block available slots; rejects with 409 Conflict if any slot is confirmed or locked."""
    blocked = block_admin_slots(
        db,
        payload.date,
        payload.hours,
        payload.reason,
        admin_id=admin.id,
        end_date=payload.end_date,
    )
    res: dict[str, object] = {"date": payload.date.isoformat(), "blocked_hours": blocked}
    if payload.end_date is not None and payload.end_date > payload.date:
        res["end_date"] = payload.end_date.isoformat()
    return res


@router.post("/unblock")
def unblock_slots(
    payload: AdminBlockSlotsRequest,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Unblock previously admin-blocked slots."""
    unblocked = unblock_admin_slots(
        db,
        payload.date,
        payload.hours,
        admin_id=admin.id,
        end_date=payload.end_date,
    )
    res: dict[str, object] = {"date": payload.date.isoformat(), "unblocked_hours": unblocked}
    if payload.end_date is not None and payload.end_date > payload.date:
        res["end_date"] = payload.end_date.isoformat()
    return res
