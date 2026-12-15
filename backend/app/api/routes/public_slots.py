from datetime import date

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import rate_limit_public_lock
from app.core.database import get_db
from app.schemas.public import (
    AvailabilityResponse,
    CreateLockRequest,
    LockResponse,
    ReleaseLockRequest,
)
from app.services.availability_service import (
    create_slot_lock,
    get_public_availability,
    release_slot_lock,
)
from app.services.email_service import queue_temp_lock_email

router = APIRouter(prefix="/public/slots", tags=["Public Slots"])


@router.get("/availability", response_model=AvailabilityResponse)
def fetch_slot_availability(
    target_date: date = Query(..., alias="date"),
    db: Session = Depends(get_db),
) -> AvailabilityResponse:
    """Retrieve authoritative hourly slot availability for a date (Asia/Kolkata)."""
    return get_public_availability(db, target_date)


@router.post(
    "/locks",
    response_model=LockResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_public_lock)],
)
def lock_slots(
    payload: CreateLockRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> LockResponse:
    """Create a temporary server-side hold on contiguous 1-hour slots."""
    lock = create_slot_lock(
        db,
        payload.date,
        payload.hours,
        customer_name=payload.customer_name,
        mobile_number=payload.mobile_number,
    )
    queue_temp_lock_email(background_tasks, db, lock)
    return lock


@router.delete("/locks/{lock_group_id}", status_code=status.HTTP_204_NO_CONTENT)
def unlock_slots(
    lock_group_id: str,
    payload: ReleaseLockRequest,
    db: Session = Depends(get_db),
) -> None:
    """Explicitly release an active temporary lock owned by the caller."""
    release_slot_lock(db, lock_group_id, payload.lock_token)
