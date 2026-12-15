from datetime import date

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.core.database import get_db
from app.models.admin_user import AdminUser
from app.schemas.admin import (
    AdminBookingItem,
    AdminCancelBookingRequest,
    AdminManualBookingRequest,
    AdminReleaseSlotsRequest,
    AdminStatusUpdateRequest,
    AdminTempLockItem,
    AdminVerifyPaymentRequest,
)
from app.services.admin_service import (
    cancel_admin_booking,
    export_bookings_csv,
    get_admin_booking_detail,
    list_active_temp_locks,
    list_admin_bookings,
    list_unconfirmed_expired_locks,
    release_admin_booking_slots,
    release_admin_temp_lock,
    to_admin_booking_item,
    update_admin_booking_status,
    verify_admin_booking_payment,
)
from app.services.booking_service import create_manual_booking
from app.services.email_service import (
    queue_booking_cancelled_email,
    queue_booking_confirmed_email,
    queue_payment_decision_email,
)

router = APIRouter(prefix="/admin/bookings", tags=["Admin Bookings"])


@router.get("", response_model=list[AdminBookingItem])
def get_bookings_list(
    search: str | None = Query(default=None),
    target_date: date | None = Query(default=None, alias="date"),
    status_filter: str | None = Query(default=None, alias="status"),
    source_filter: str | None = Query(default=None, alias="source"),
    _admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> list[AdminBookingItem]:
    """List and filter booking records for management and history."""
    return list_admin_bookings(
        db,
        search=search,
        target_date=target_date,
        status_filter=status_filter,
        source_filter=source_filter,
    )


@router.get("/export.csv")
def export_bookings(
    search: str | None = Query(default=None),
    target_date: date | None = Query(default=None, alias="date"),
    status_filter: str | None = Query(default=None, alias="status"),
    source_filter: str | None = Query(default=None, alias="source"),
    _admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> Response:
    """Export filtered booking records as CSV."""
    records = list_admin_bookings(
        db,
        search=search,
        target_date=target_date,
        status_filter=status_filter,
        source_filter=source_filter,
    )
    csv_body = export_bookings_csv(records)
    return Response(
        content=csv_body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="tecton-turf-bookings.csv"'},
    )


@router.post("/manual", response_model=AdminBookingItem, status_code=status.HTTP_201_CREATED)
def create_admin_manual_booking(
    payload: AdminManualBookingRequest,
    background_tasks: BackgroundTasks,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminBookingItem:
    """Create a manual phone/walk-in booking using the same slot availability & locking rules."""
    booking = create_manual_booking(db, payload, admin_id=admin.id)
    item = to_admin_booking_item(booking)
    queue_booking_confirmed_email(
        background_tasks,
        db,
        booking=item,
        mobile_number=item.mobile_number,
        source_label=f"Admin Manual ({admin.full_name})",
    )
    return item


@router.get("/locks", response_model=list[AdminTempLockItem])
def get_active_temp_locks(
    _admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> list[AdminTempLockItem]:
    """List active guest checkout temporary slot locks."""
    return list_active_temp_locks(db)


@router.get("/locks/history", response_model=list[AdminTempLockItem])
def get_unconfirmed_locks_history(
    search: str | None = Query(default=None),
    _admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> list[AdminTempLockItem]:
    """List expired or released temporary holds that never completed confirmation."""
    return list_unconfirmed_expired_locks(db, search=search)


@router.post("/locks/{lock_group_id}/release")
def post_release_temp_lock(
    lock_group_id: str,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    """Release an active temporary slot lock early."""
    return release_admin_temp_lock(db, lock_group_id, admin_id=admin.id)


@router.get("/{booking_id_or_code}", response_model=AdminBookingItem)
def get_booking_detail(
    booking_id_or_code: str,
    _admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminBookingItem:
    """Retrieve full booking details for authorized admin."""
    return get_admin_booking_detail(db, booking_id_or_code)


@router.patch("/{booking_id_or_code}/status", response_model=AdminBookingItem)
def patch_booking_status(
    booking_id_or_code: str,
    payload: AdminStatusUpdateRequest,
    background_tasks: BackgroundTasks,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminBookingItem:
    """Update booking status (e.g., completed, no_show, expired, cancelled) with audit logging."""
    item = update_admin_booking_status(
        db,
        booking_id_or_code,
        payload.status,
        payload.reason,
        admin_id=admin.id,
    )
    if payload.status == "cancelled":
        queue_booking_cancelled_email(
            background_tasks,
            db,
            booking=item,
            mobile_number=item.mobile_number,
            cancelled_by=f"Admin ({admin.full_name})",
            reason=item.cancellation_reason,
        )
    return item


@router.post("/{booking_id_or_code}/cancel", response_model=AdminBookingItem)
def post_admin_cancel_booking(
    booking_id_or_code: str,
    payload: AdminCancelBookingRequest,
    background_tasks: BackgroundTasks,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminBookingItem:
    """Cancel a booking as admin (supports cutoff override, logged to audit_logs)."""
    item = cancel_admin_booking(
        db,
        booking_id_or_code,
        payload.reason,
        payload.override_cutoff,
        admin_id=admin.id,
    )
    queue_booking_cancelled_email(
        background_tasks,
        db,
        booking=item,
        mobile_number=item.mobile_number,
        cancelled_by=f"Admin ({admin.full_name})",
        reason=item.cancellation_reason,
    )
    return item


@router.post("/{booking_id_or_code}/release-slots", response_model=AdminBookingItem)
def post_admin_release_booking_slots(
    booking_id_or_code: str,
    payload: AdminReleaseSlotsRequest,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminBookingItem:
    """Release reserved slots for a no-show booking so other guests can book them."""
    return release_admin_booking_slots(
        db,
        booking_id_or_code,
        payload.reason,
        admin_id=admin.id,
    )


@router.post("/{booking_id_or_code}/verify-payment", response_model=AdminBookingItem)
def post_admin_verify_booking_payment(
    booking_id_or_code: str,
    payload: AdminVerifyPaymentRequest,
    background_tasks: BackgroundTasks,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminBookingItem:
    """Verify or reject a customer's 20% UPI advance payment."""
    item = verify_admin_booking_payment(
        db,
        booking_id_or_code,
        payload.decision,
        payload.note,
        admin_id=admin.id,
    )
    queue_payment_decision_email(
        background_tasks,
        db,
        booking=item,
        decision=payload.decision,
        note=payload.note,
    )
    return item
