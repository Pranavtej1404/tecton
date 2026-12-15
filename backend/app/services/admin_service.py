import csv
import io
import uuid
from datetime import date, timedelta

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.security import verify_password
from app.models.admin_user import AdminUser
from app.models.audit_log import AuditLog
from app.models.blocked_slot import BlockedSlot
from app.models.booking import Booking
from app.models.booking_slot import BookingSlot
from app.models.slot_lock import SlotLock
from app.schemas.admin import (
    AdminActivityResponse,
    AdminBookingItem,
    AdminDashboardResponse,
    AdminDiscountItem,
    AdminTempLockItem,
)
from app.services.audit_service import record_audit_log
from app.services.availability_service import get_public_availability, release_expired_locks
from app.services.discount_service import format_discount_time_window, list_all_discounts
from app.services.settings_service import get_or_create_app_settings
from app.utils.booking_helpers import acquire_slot_advisory_locks, calculate_booking_amounts
from app.utils.time import ensure_utc, format_hour_range, now_utc, pad_hour, today_local


def authenticate_admin(db: Session, identifier: str, password: str) -> AdminUser:
    clean_id = identifier.strip().lower()
    admin = db.scalar(
        select(AdminUser).where(
            or_(
                AdminUser.username == clean_id,
                AdminUser.email == clean_id,
            )
        )
    )
    if admin is None or not admin.is_active or not verify_password(password, admin.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "detail": "Invalid admin credentials.",
                "code": "INVALID_CREDENTIALS",
            },
        )
    return admin


def to_admin_booking_item(booking: Booking) -> AdminBookingItem:
    slots_active = any(slot.is_active for slot in booking.slots)
    return AdminBookingItem(
        id=str(booking.id),
        booking_code=booking.booking_code,
        customer_name=booking.customer_name_snapshot or "Guest Player",
        mobile_number=booking.mobile_snapshot,
        date=booking.booking_date,
        start_hour=booking.start_hour,
        end_hour=booking.end_hour,
        start_time=pad_hour(booking.start_hour),
        end_time=pad_hour(booking.end_hour),
        slot_count=booking.slot_count,
        status=booking.status,  # type: ignore[arg-type]
        source=booking.source,  # type: ignore[arg-type]
        slots_active=slots_active,
        payment_status=booking.payment_status,
        payment_provider=booking.payment_provider,
        payment_ref=booking.payment_ref,
        utr_number=booking.provider_order_id,
        original_amount_inr=booking.original_amount_inr or booking.total_amount_inr,
        discount_percent=booking.discount_percent,
        discount_amount_inr=booking.discount_amount_inr,
        discount_label=booking.discount_label,
        total_amount_inr=booking.total_amount_inr,
        advance_amount_inr=booking.advance_amount_inr,
        cancellation_reason=booking.cancellation_reason,
        cancelled_at=booking.cancelled_at,
        created_at=booking.created_at,
    )


def _build_temp_lock_items(rows: list[SlotLock], cfg) -> list[AdminTempLockItem]:
    grouped: dict[uuid.UUID, list[SlotLock]] = {}
    for row in rows:
        grouped.setdefault(row.lock_group_id, []).append(row)

    items: list[AdminTempLockItem] = []
    for group_id, group_rows in grouped.items():
        hours = sorted(r.hour_of_day for r in group_rows)
        start_hour = hours[0]
        end_hour = hours[-1] + 1
        slot_count = len(hours)
        first = group_rows[0]
        if first.original_amount_inr > 0 or first.discount_amount_inr > 0:
            original_amount_inr = first.original_amount_inr or (slot_count * max(0, cfg.hourly_rate_inr))
            discount_percent = first.discount_percent
            discount_amount_inr = first.discount_amount_inr
            discount_label = first.discount_label
            total_amount_inr = max(0, original_amount_inr - discount_amount_inr)
            safe_pct = max(0, min(100, cfg.advance_percent))
            advance_amount_inr = (total_amount_inr * safe_pct + 50) // 100
        else:
            total_amount_inr, advance_amount_inr = calculate_booking_amounts(
                slot_count, cfg.hourly_rate_inr, cfg.advance_percent
            )
            original_amount_inr = total_amount_inr
            discount_percent = 0
            discount_amount_inr = 0
            discount_label = None
        expires_utc = ensure_utc(first.expires_at)
        released_utc = ensure_utc(first.released_at) if first.released_at is not None else None
        if released_utc is None:
            lock_status = "active"
        elif released_utc >= expires_utc:
            lock_status = "expired"
        else:
            lock_status = "released"

        items.append(
            AdminTempLockItem(
                lock_group_id=str(group_id),
                payment_ref=first.payment_ref,
                customer_name=first.customer_name,
                mobile_number=first.mobile_number,
                date=first.slot_date,
                start_hour=start_hour,
                end_hour=end_hour,
                start_time=pad_hour(start_hour),
                end_time=pad_hour(end_hour),
                slot_count=slot_count,
                original_amount_inr=original_amount_inr,
                discount_percent=discount_percent,
                discount_amount_inr=discount_amount_inr,
                discount_label=discount_label,
                total_amount_inr=total_amount_inr,
                advance_amount_inr=advance_amount_inr,
                status=lock_status,  # type: ignore[arg-type]
                expires_at=expires_utc,
                released_at=released_utc,
                created_at=ensure_utc(first.created_at),
            )
        )
    return items


def list_active_temp_locks(db: Session, *, release_first: bool = True) -> list[AdminTempLockItem]:
    """Return active non-expired guest checkout slot locks grouped by lock_group_id."""
    if release_first:
        release_expired_locks(db)
        db.commit()

    cfg = get_or_create_app_settings(db)
    rows = db.scalars(
        select(SlotLock)
        .where(SlotLock.released_at.is_(None))
        .order_by(SlotLock.slot_date.asc(), SlotLock.hour_of_day.asc(), SlotLock.created_at.asc())
    ).all()
    return _build_temp_lock_items(list(rows), cfg)


def list_unconfirmed_expired_locks(
    db: Session,
    *,
    search: str | None = None,
    limit: int = 50,
) -> list[AdminTempLockItem]:
    """Return expired or released temporary locks that were never confirmed as a booking."""
    release_expired_locks(db)
    db.commit()

    cfg = get_or_create_app_settings(db)
    booked_refs_subquery = select(Booking.payment_ref).where(Booking.payment_ref.is_not(None))
    stmt = (
        select(SlotLock)
        .where(
            SlotLock.released_at.is_not(None),
            SlotLock.converted_booking_code.is_(None),
            or_(SlotLock.payment_ref.is_(None), ~SlotLock.payment_ref.in_(booked_refs_subquery)),
        )
        .order_by(SlotLock.released_at.desc(), SlotLock.created_at.desc(), SlotLock.hour_of_day.asc())
    )
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                SlotLock.payment_ref.ilike(pattern),
                SlotLock.mobile_number.ilike(pattern),
                SlotLock.customer_name.ilike(pattern),
            )
        )

    rows = db.scalars(stmt).all()
    return _build_temp_lock_items(list(rows), cfg)[:limit]


def release_admin_temp_lock(
    db: Session,
    lock_group_id: str,
    *,
    admin_id: uuid.UUID,
) -> dict[str, object]:
    """Allow an admin to release an active temporary lock early so slots reopen immediately."""
    try:
        group_uuid = uuid.UUID(lock_group_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid lock identifier.", "code": "INVALID_LOCK_ID"},
        ) from exc

    release_expired_locks(db)
    locks = db.scalars(
        select(SlotLock).where(
            SlotLock.lock_group_id == group_uuid,
            SlotLock.released_at.is_(None),
        )
    ).all()
    if not locks:
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "detail": "Temporary lock already expired or released.",
                "code": "LOCK_NOT_FOUND",
            },
        )

    current_utc = now_utc()
    released_hours = sorted(lock.hour_of_day for lock in locks)
    slot_date = locks[0].slot_date
    payment_ref = locks[0].payment_ref
    for lock in locks:
        lock.released_at = current_utc

    record_audit_log(
        db,
        actor_type="admin",
        actor_id=str(admin_id),
        action="temp_lock_released",
        entity_type="slot_lock",
        entity_id=str(group_uuid),
        metadata={
            "date": slot_date.isoformat(),
            "hours": released_hours,
            "payment_ref": payment_ref,
        },
    )
    db.commit()
    return {
        "lock_group_id": str(group_uuid),
        "date": slot_date.isoformat(),
        "released_hours": released_hours,
        "payment_ref": payment_ref,
    }


def get_dashboard_summary(db: Session) -> AdminDashboardResponse:
    today = today_local()
    availability = get_public_availability(db, today)
    available_count = sum(1 for s in availability.slots if s.is_selectable)
    active_locks = list_active_temp_locks(db, release_first=False)
    temp_locked_slots_count = sum(lock.slot_count for lock in active_locks)

    todays_bookings = db.scalars(
        select(Booking)
        .options(selectinload(Booking.slots))
        .where(Booking.booking_date == today, Booking.status.in_(["confirmed", "completed"]))
        .order_by(Booking.start_hour.asc())
    ).all()

    upcoming_bookings = db.scalars(
        select(Booking).where(Booking.booking_date > today, Booking.status == "confirmed")
    ).all()

    cancelled_today = db.scalars(
        select(Booking).where(Booking.booking_date == today, Booking.status == "cancelled")
    ).all()

    blocked_today = db.scalars(
        select(BlockedSlot).where(BlockedSlot.slot_date == today, BlockedSlot.is_active.is_(True))
    ).all()

    logs = db.scalars(
        select(AuditLog).order_by(AuditLog.created_at.desc()).limit(10)
    ).all()
    all_discounts = list_all_discounts(db)

    return AdminDashboardResponse(
        date=today,
        todays_bookings_count=len(todays_bookings),
        upcoming_bookings_count=len(upcoming_bookings),
        available_slots_count=available_count,
        blocked_slots_count=len(blocked_today),
        cancelled_today_count=len(cancelled_today),
        temp_locked_slots_count=temp_locked_slots_count,
        todays_schedule=[to_admin_booking_item(b) for b in todays_bookings],
        active_locks=active_locks,
        discounts=[
            AdminDiscountItem(
                id=str(d.id),
                name=d.name,
                discount_percent=d.discount_percent,
                start_date=d.start_date,
                end_date=d.end_date,
                start_hour=d.start_hour,
                end_hour=d.end_hour,
                time_window_label=format_discount_time_window(d.start_hour, d.end_hour),
                is_active=d.is_active,
                created_at=ensure_utc(d.created_at),
            )
            for d in all_discounts
        ],
        recent_activity=[
            AdminActivityResponse(
                id=str(log.id),
                action=log.action,
                entity_type=log.entity_type,
                entity_id=log.entity_id,
                metadata=log.metadata_json,
                created_at=log.created_at,
            )
            for log in logs
        ],
    )


def list_admin_bookings(
    db: Session,
    *,
    search: str | None = None,
    target_date: date | None = None,
    status_filter: str | None = None,
    source_filter: str | None = None,
) -> list[AdminBookingItem]:
    stmt = (
        select(Booking)
        .options(selectinload(Booking.slots))
        .order_by(Booking.booking_date.desc(), Booking.start_hour.asc())
    )

    if target_date is not None:
        stmt = stmt.where(Booking.booking_date == target_date)
    if status_filter and status_filter != "all":
        stmt = stmt.where(Booking.status == status_filter)
    if source_filter and source_filter != "all":
        stmt = stmt.where(Booking.source == source_filter)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Booking.booking_code.ilike(pattern),
                Booking.mobile_snapshot.ilike(pattern),
                Booking.customer_name_snapshot.ilike(pattern),
                Booking.payment_ref.ilike(pattern),
                Booking.provider_order_id.ilike(pattern),
            )
        )

    rows = db.scalars(stmt).all()
    return [to_admin_booking_item(row) for row in rows]


def _find_booking(db: Session, booking_id_or_code: str) -> Booking:
    booking: Booking | None = None
    try:
        uid = uuid.UUID(booking_id_or_code)
        booking = db.scalar(
            select(Booking).options(selectinload(Booking.slots)).where(Booking.id == uid)
        )
    except ValueError:
        booking = db.scalar(
            select(Booking)
            .options(selectinload(Booking.slots))
            .where(Booking.booking_code == booking_id_or_code.strip().upper())
        )

    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Booking not found.", "code": "BOOKING_NOT_FOUND"},
        )
    return booking


def get_admin_booking_detail(db: Session, booking_id_or_code: str) -> AdminBookingItem:
    return to_admin_booking_item(_find_booking(db, booking_id_or_code))


def update_admin_booking_status(
    db: Session,
    booking_id_or_code: str,
    new_status: str,
    reason: str | None,
    *,
    admin_id: uuid.UUID,
) -> AdminBookingItem:
    booking = _find_booking(db, booking_id_or_code)
    prev_status = booking.status

    if prev_status == "cancelled" and new_status != "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "Cancelled bookings remain archived and cannot be reactivated directly.",
                "code": "INVALID_STATUS_TRANSITION",
            },
        )

    booking.status = new_status
    if new_status in {"cancelled", "expired"}:
        if new_status == "cancelled":
            booking.cancelled_at = now_utc()
            booking.cancellation_reason = (
                reason.strip() if reason and reason.strip() else "Cancelled by admin"
            )
        for slot in booking.slots:
            slot.is_active = False

    record_audit_log(
        db,
        actor_type="admin",
        actor_id=str(admin_id),
        action="booking_status_update",
        entity_type="booking",
        entity_id=booking.booking_code,
        metadata={"from": prev_status, "to": new_status, "reason": reason},
    )
    db.commit()
    db.refresh(booking)
    return to_admin_booking_item(booking)


def cancel_admin_booking(
    db: Session,
    booking_id_or_code: str,
    reason: str | None,
    override_cutoff: bool,
    *,
    admin_id: uuid.UUID,
) -> AdminBookingItem:
    booking = _find_booking(db, booking_id_or_code)
    if booking.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"detail": "Booking is already cancelled.", "code": "ALREADY_CANCELLED"},
        )

    booking.status = "cancelled"
    booking.cancelled_at = now_utc()
    booking.cancellation_reason = (
        reason.strip() if reason and reason.strip() else "Cancelled by admin"
    )
    for slot in booking.slots:
        slot.is_active = False

    record_audit_log(
        db,
        actor_type="admin",
        actor_id=str(admin_id),
        action="admin_booking_cancel",
        entity_type="booking",
        entity_id=booking.booking_code,
        metadata={
            "override_cutoff": override_cutoff,
            "reason": booking.cancellation_reason,
        },
    )
    db.commit()
    db.refresh(booking)
    return to_admin_booking_item(booking)


def release_admin_booking_slots(
    db: Session,
    booking_id_or_code: str,
    reason: str | None,
    *,
    admin_id: uuid.UUID,
) -> AdminBookingItem:
    """Release active reserved slots for a no-show (or confirmed) booking so others can book."""
    booking = _find_booking(db, booking_id_or_code)
    if booking.status not in {"no_show", "confirmed"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": f"Cannot release slots for a {booking.status} booking.",
                "code": "INVALID_STATUS_TRANSITION",
            },
        )

    if booking.status == "confirmed":
        booking.status = "cancelled"
        booking.cancelled_at = now_utc()
        booking.cancellation_reason = (
            reason.strip() if reason and reason.strip() else "Slot released by admin"
        )
    elif reason and reason.strip():
        booking.cancellation_reason = reason.strip()

    released_hours: list[int] = []
    for slot in booking.slots:
        if slot.is_active:
            slot.is_active = False
            released_hours.append(slot.hour_of_day)

    if released_hours:
        record_audit_log(
            db,
            actor_type="admin",
            actor_id=str(admin_id),
            action="booking_slots_released",
            entity_type="booking",
            entity_id=booking.booking_code,
            metadata={
                "status": booking.status,
                "released_hours": sorted(released_hours),
                "reason": reason,
            },
        )
    db.commit()
    db.refresh(booking)
    return to_admin_booking_item(booking)


def verify_admin_booking_payment(
    db: Session,
    booking_id_or_code: str,
    decision: str,
    note: str | None,
    *,
    admin_id: uuid.UUID,
) -> AdminBookingItem:
    """Verify or reject a customer's submitted 20% UPI advance payment."""
    booking = _find_booking(db, booking_id_or_code)
    if decision == "verify":
        booking.payment_status = "verified"
        record_audit_log(
            db,
            actor_type="admin",
            actor_id=str(admin_id),
            action="payment_verified",
            entity_type="booking",
            entity_id=booking.booking_code,
            metadata={
                "payment_ref": booking.payment_ref,
                "utr_number": booking.provider_order_id,
                "advance_amount_inr": booking.advance_amount_inr,
                "note": note,
            },
        )
    else:
        booking.payment_status = "rejected"
        if booking.status != "cancelled":
            booking.status = "cancelled"
            booking.cancelled_at = now_utc()
            booking.cancellation_reason = (
                note.strip() if note and note.strip() else "UPI advance payment rejected by admin"
            )
        for slot in booking.slots:
            slot.is_active = False
        record_audit_log(
            db,
            actor_type="admin",
            actor_id=str(admin_id),
            action="payment_rejected",
            entity_type="booking",
            entity_id=booking.booking_code,
            metadata={
                "payment_ref": booking.payment_ref,
                "utr_number": booking.provider_order_id,
                "note": note,
            },
        )
    db.commit()
    db.refresh(booking)
    return to_admin_booking_item(booking)


def _expand_date_range(start_date: date, end_date: date | None) -> list[date]:
    if end_date is None or end_date == start_date:
        return [start_date]
    if end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "End date cannot be earlier than start date.", "code": "INVALID_DATE_RANGE"},
        )
    total_days = (end_date - start_date).days + 1
    if total_days > 31:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Date range cannot exceed 31 days at once.", "code": "DATE_RANGE_TOO_LARGE"},
        )
    return [start_date + timedelta(days=offset) for offset in range(total_days)]


def block_admin_slots(
    db: Session,
    target_date: date,
    hours: list[int],
    reason: str | None,
    *,
    admin_id: uuid.UUID,
    end_date: date | None = None,
) -> list[int]:
    sorted_hours = sorted(set(hours))
    for h in sorted_hours:
        if h < 0 or h > 23:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={"detail": "Invalid slot hour.", "code": "INVALID_HOUR"},
            )

    dates = _expand_date_range(target_date, end_date)
    release_expired_locks(db)

    first_day_newly_blocked: list[int] = []
    for day in dates:
        acquire_slot_advisory_locks(db, day, sorted_hours)

        # Never silently override a confirmed booking
        booked_rows = db.execute(
            select(BookingSlot.hour_of_day, Booking.booking_code)
            .join(Booking, Booking.id == BookingSlot.booking_id)
            .where(
                BookingSlot.slot_date == day,
                BookingSlot.hour_of_day.in_(sorted_hours),
                BookingSlot.is_active.is_(True),
            )
        ).all()
        if booked_rows:
            db.rollback()
            hr, code = booked_rows[0]
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": f"Conflict on {day.isoformat()} {format_hour_range(hr, hr + 1)}: slot holds confirmed booking {code}. Cancel or release the booking explicitly before blocking.",
                    "code": "BOOKED_SLOT_CONFLICT",
                },
            )

        locked_hours = db.scalars(
            select(SlotLock.hour_of_day).where(
                SlotLock.slot_date == day,
                SlotLock.hour_of_day.in_(sorted_hours),
                SlotLock.released_at.is_(None),
            )
        ).all()
        if locked_hours:
            db.rollback()
            hr = locked_hours[0]
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": f"Conflict on {day.isoformat()} {format_hour_range(hr, hr + 1)}: slot is temporarily locked during guest checkout.",
                    "code": "LOCKED_SLOT_CONFLICT",
                },
            )

        existing_blocked = set(
            db.scalars(
                select(BlockedSlot.hour_of_day).where(
                    BlockedSlot.slot_date == day,
                    BlockedSlot.hour_of_day.in_(sorted_hours),
                    BlockedSlot.is_active.is_(True),
                )
            ).all()
        )

        newly_blocked: list[int] = []
        for hr in sorted_hours:
            if hr not in existing_blocked:
                db.add(
                    BlockedSlot(
                        slot_date=day,
                        hour_of_day=hr,
                        reason=reason.strip() if reason and reason.strip() else "Admin blocked",
                        is_active=True,
                        blocked_by_admin_id=admin_id,
                    )
                )
                newly_blocked.append(hr)

        if day == target_date:
            first_day_newly_blocked = newly_blocked

        if newly_blocked:
            record_audit_log(
                db,
                actor_type="admin",
                actor_id=str(admin_id),
                action="slot_block",
                entity_type="blocked_slot",
                entity_id=day.isoformat(),
                metadata={"hours": newly_blocked, "reason": reason},
            )

    db.commit()
    return first_day_newly_blocked


def unblock_admin_slots(
    db: Session,
    target_date: date,
    hours: list[int],
    *,
    admin_id: uuid.UUID,
    end_date: date | None = None,
) -> list[int]:
    sorted_hours = sorted(set(hours))
    dates = _expand_date_range(target_date, end_date)
    first_day_unblocked: list[int] = []

    for day in dates:
        rows = db.scalars(
            select(BlockedSlot).where(
                BlockedSlot.slot_date == day,
                BlockedSlot.hour_of_day.in_(sorted_hours),
                BlockedSlot.is_active.is_(True),
            )
        ).all()

        unblocked: list[int] = []
        for row in rows:
            row.is_active = False
            unblocked.append(row.hour_of_day)

        if day == target_date:
            first_day_unblocked = sorted(unblocked)

        if unblocked:
            record_audit_log(
                db,
                actor_type="admin",
                actor_id=str(admin_id),
                action="slot_unblock",
                entity_type="blocked_slot",
                entity_id=day.isoformat(),
                metadata={"hours": sorted(unblocked)},
            )

    db.commit()
    return first_day_unblocked


def _csv_safe(val: object) -> str:
    s = str(val)
    if s and s[0] in ("=", "+", "-", "@"):
        return f"'{s}"
    return s


def export_bookings_csv(records: list[AdminBookingItem]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Booking ID",
            "Customer Name",
            "Mobile Number",
            "Date",
            "Start Time",
            "End Time",
            "Duration (Hours)",
            "Status",
            "Source",
            "Total (INR)",
            "Advance (INR)",
            "Payment Ref",
            "UTR",
            "Payment Status",
        ]
    )
    for r in records:
        writer.writerow(
            [
                _csv_safe(r.booking_code),
                _csv_safe(r.customer_name),
                _csv_safe(r.mobile_number),
                r.date.isoformat(),
                r.start_time,
                r.end_time,
                r.slot_count,
                r.status,
                "Admin/Manual" if r.source == "admin_manual" else "Customer",
                r.total_amount_inr,
                r.advance_amount_inr,
                _csv_safe(r.payment_ref or ""),
                _csv_safe(r.utr_number or ""),
                r.payment_status,
            ]
        )
    return buf.getvalue()
