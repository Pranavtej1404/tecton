from fastapi import APIRouter, BackgroundTasks, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import rate_limit_public_lookup
from app.core.database import get_db
from app.schemas.public import (
    BookingLookupRequest,
    CreateBookingRequest,
    CustomerCancelRequest,
    PublicBookingResponse,
)
from app.services.booking_service import (
    cancel_public_booking,
    create_booking_from_lock,
    get_public_booking_by_code,
    lookup_public_booking,
)
from app.services.email_service import (
    queue_booking_cancelled_email,
    queue_booking_confirmed_email,
)
from app.utils.booking_helpers import normalize_mobile

router = APIRouter(prefix="/public/bookings", tags=["Public Bookings"])


@router.post("", response_model=PublicBookingResponse, status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: CreateBookingRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> PublicBookingResponse:
    """Confirm a booking transactionally from an active temporary slot lock."""
    res = create_booking_from_lock(db, payload)
    queue_booking_confirmed_email(
        background_tasks,
        db,
        booking=res,
        mobile_number=normalize_mobile(payload.mobile_number),
        source_label="Online Guest Checkout",
    )
    return res


@router.post(
    "/lookup",
    response_model=PublicBookingResponse,
    dependencies=[Depends(rate_limit_public_lookup)],
)
def lookup_booking(
    payload: BookingLookupRequest,
    db: Session = Depends(get_db),
) -> PublicBookingResponse:
    """Retrieve a customer booking using both Booking ID and registered mobile number."""
    return lookup_public_booking(db, payload.booking_code, payload.mobile_number)


@router.get(
    "/{booking_code}",
    response_model=PublicBookingResponse,
    dependencies=[Depends(rate_limit_public_lookup)],
)
def get_booking_confirmation(
    booking_code: str,
    db: Session = Depends(get_db),
) -> PublicBookingResponse:
    """Retrieve masked confirmation summary for a Booking ID."""
    return get_public_booking_by_code(db, booking_code)


@router.post(
    "/{booking_code}/cancel",
    response_model=PublicBookingResponse,
    dependencies=[Depends(rate_limit_public_lookup)],
)
def cancel_booking(
    booking_code: str,
    payload: CustomerCancelRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> PublicBookingResponse:
    """Cancel an eligible customer booking after verifying registered mobile number and cutoff policy."""
    res = cancel_public_booking(db, booking_code, payload.mobile_number, payload.reason)
    queue_booking_cancelled_email(
        background_tasks,
        db,
        booking=res,
        mobile_number=normalize_mobile(payload.mobile_number),
        cancelled_by="Customer",
        reason=payload.reason or "Cancelled by customer",
    )
    return res
