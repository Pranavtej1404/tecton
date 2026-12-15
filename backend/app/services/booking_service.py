import secrets
import uuid
from datetime import timedelta

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.models.blocked_slot import BlockedSlot
from app.models.booking import Booking
from app.models.booking_slot import BookingSlot
from app.models.customer import Customer
from app.models.slot_lock import SlotLock
from app.schemas.admin import AdminManualBookingRequest
from app.schemas.public import CreateBookingRequest, PublicBookingResponse
from app.services.audit_service import record_audit_log
from app.services.availability_service import _validate_slots_within_schedule, release_expired_locks
from app.services.discount_service import calculate_discounted_pricing, list_active_discounts_for_date
from app.services.settings_service import get_or_create_app_settings
from app.utils.booking_helpers import (
    acquire_slot_advisory_locks,
    calculate_booking_amounts,
    generate_booking_code,
    generate_payment_ref,
    mask_mobile,
    normalize_mobile,
    normalize_utr,
    validate_contiguous_hours,
)
from app.utils.time import (
    ensure_utc,
    format_hour_range,
    now_local,
    now_utc,
    pad_hour,
    slot_start_datetime_local,
)


def _compute_cancellation_eligibility(
    booking: Booking,
    cutoff_hours: int,
) -> tuple[bool, str]:
    if booking.status == "cancelled":
        return False, "Booking already cancelled."
    if booking.status == "completed":
        return False, "Match already completed."
    if booking.status == "expired":
        return False, "Booking has expired."
    if booking.status == "no_show":
        return False, "Booking marked as no-show."

    start_dt = slot_start_datetime_local(booking.booking_date, booking.start_hour)
    cutoff_dt = start_dt - timedelta(hours=cutoff_hours)
    if now_local() > cutoff_dt:
        return (
            False,
            f"Cancellation unavailable within {cutoff_hours} hour(s) of match start time.",
        )

    return True, f"Eligible (more than {cutoff_hours} hour(s) before match start)."


def to_public_booking_response(booking: Booking, cutoff_hours: int) -> PublicBookingResponse:
    eligible, reason = _compute_cancellation_eligibility(booking, cutoff_hours)
    duration_label = (
        "1 Hour (1 Slot)"
        if booking.slot_count == 1
        else f"{booking.slot_count} Hours ({booking.slot_count} Slots)"
    )
    total_inr = booking.total_amount_inr
    advance_inr = booking.advance_amount_inr
    return PublicBookingResponse(
        booking_code=booking.booking_code,
        customer_name=booking.customer_name_snapshot or "Guest Player",
        masked_mobile=mask_mobile(booking.mobile_snapshot),
        date=booking.booking_date,
        start_time=pad_hour(booking.start_hour),
        end_time=pad_hour(booking.end_hour),
        duration_label=duration_label,
        slot_count=booking.slot_count,
        status=booking.status,  # type: ignore[arg-type]
        cancellation_eligible=eligible,
        cancellation_cutoff_hours=cutoff_hours,
        eligibility_reason=reason,
        original_amount_inr=booking.original_amount_inr or total_inr,
        discount_percent=booking.discount_percent,
        discount_amount_inr=booking.discount_amount_inr,
        discount_label=booking.discount_label,
        total_amount_inr=total_inr,
        advance_amount_inr=advance_inr,
        balance_amount_inr=max(0, total_inr - advance_inr),
        payment_status=booking.payment_status,
        payment_ref=booking.payment_ref,
        utr_number=booking.provider_order_id,
    )


def _get_or_create_customer(db: Session, mobile: str, name: str | None) -> Customer:
    customer = db.scalar(select(Customer).where(Customer.mobile_number == mobile))
    clean_name = name.strip() if name and name.strip() else None
    if customer is None:
        customer = Customer(mobile_number=mobile, name=clean_name)
        db.add(customer)
        db.flush()
    elif clean_name and not customer.name:
        customer.name = clean_name
    return customer


def create_booking_from_lock(db: Session, payload: CreateBookingRequest) -> PublicBookingResponse:
    try:
        mobile = normalize_mobile(payload.mobile_number)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": str(exc), "code": "INVALID_MOBILE"},
        ) from exc

    try:
        group_uuid = uuid.UUID(payload.lock_group_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid lock identifier.", "code": "INVALID_LOCK_ID"},
        ) from exc

    cfg = get_or_create_app_settings(db)
    current_utc = now_utc()

    locks = db.scalars(
        select(SlotLock)
        .where(SlotLock.lock_group_id == group_uuid)
        .order_by(SlotLock.hour_of_day.asc())
    ).all()

    if not locks:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "Temporary slot lock not found. Please select your slots again.",
                "code": "LOCK_NOT_FOUND",
            },
        )

    if not secrets.compare_digest(locks[0].lock_token, payload.lock_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Invalid slot lock token.", "code": "INVALID_LOCK_TOKEN"},
        )

    if any(lock.released_at is not None for lock in locks):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "This temporary slot lock has already been released or expired. Please re-select your slots.",
                "code": "LOCK_EXPIRED",
            },
        )

    if any(ensure_utc(lock.expires_at) <= current_utc for lock in locks):
        for lock in locks:
            lock.released_at = current_utc
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "Your temporary slot hold expired. Please select available slots again.",
                "code": "LOCK_EXPIRED",
            },
        )

    target_date = locks[0].slot_date
    hours = [lock.hour_of_day for lock in locks]
    validate_contiguous_hours(hours)
    _validate_slots_within_schedule(cfg, target_date, hours)

    if locks[0].original_amount_inr > 0 or locks[0].discount_amount_inr > 0:
        original_amount_inr = locks[0].original_amount_inr or (len(hours) * max(0, cfg.hourly_rate_inr))
        discount_percent = locks[0].discount_percent
        discount_amount_inr = locks[0].discount_amount_inr
        discount_label = locks[0].discount_label
        total_amount_inr = max(0, original_amount_inr - discount_amount_inr)
        safe_adv_pct = max(0, min(100, cfg.advance_percent))
        advance_amount_inr = (total_amount_inr * safe_adv_pct + 50) // 100
    else:
        date_discounts = list_active_discounts_for_date(db, target_date)
        pricing = calculate_discounted_pricing(
            date_discounts,
            target_date,
            hours,
            cfg.hourly_rate_inr,
            cfg.advance_percent,
        )
        original_amount_inr = pricing.original_amount_inr
        discount_percent = pricing.discount_percent
        discount_amount_inr = pricing.discount_amount_inr
        discount_label = pricing.discount_label
        total_amount_inr = pricing.total_amount_inr
        advance_amount_inr = pricing.advance_amount_inr

    upi_required = bool(settings.UPI_ID.strip() and advance_amount_inr > 0)
    clean_utr: str | None = None
    if upi_required:
        if not payload.utr_number or not payload.utr_number.strip():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "detail": "Please pay the 20% UPI advance and enter your UTR / Transaction ID.",
                    "code": "UTR_REQUIRED",
                },
            )
        try:
            clean_utr = normalize_utr(payload.utr_number)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={"detail": str(exc), "code": "INVALID_UTR"},
            ) from exc

        existing_utr_booking = db.scalar(
            select(Booking.booking_code).where(
                Booking.provider_order_id == clean_utr,
                Booking.status != "cancelled",
            )
        )
        if existing_utr_booking is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": "This UPI UTR / Transaction ID has already been submitted for another booking.",
                    "code": "DUPLICATE_UTR",
                },
            )
    elif payload.utr_number and payload.utr_number.strip():
        try:
            clean_utr = normalize_utr(payload.utr_number)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={"detail": str(exc), "code": "INVALID_UTR"},
            ) from exc

    payment_ref = locks[0].payment_ref or generate_payment_ref()

    try:
        acquire_slot_advisory_locks(db, target_date, hours)

        booked = db.scalars(
            select(BookingSlot.hour_of_day).where(
                BookingSlot.slot_date == target_date,
                BookingSlot.hour_of_day.in_(hours),
                BookingSlot.is_active.is_(True),
            )
        ).all()
        if booked:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": f"Slot {format_hour_range(booked[0], booked[0] + 1)} is already booked.",
                    "code": "SLOT_ALREADY_BOOKED",
                },
            )

        blocked = db.scalars(
            select(BlockedSlot.hour_of_day).where(
                BlockedSlot.slot_date == target_date,
                BlockedSlot.hour_of_day.in_(hours),
                BlockedSlot.is_active.is_(True),
            )
        ).all()
        if blocked:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": f"Slot {format_hour_range(blocked[0], blocked[0] + 1)} was blocked by administration.",
                    "code": "SLOT_BLOCKED",
                },
            )

        resolved_name = (
            payload.customer_name.strip()
            if payload.customer_name and payload.customer_name.strip()
            else locks[0].customer_name
        )
        customer = _get_or_create_customer(db, mobile, resolved_name)
        booking_code = generate_booking_code(target_date)
        while db.scalar(select(Booking.id).where(Booking.booking_code == booking_code)):
            booking_code = generate_booking_code(target_date)

        booking = Booking(
            booking_code=booking_code,
            customer_id=customer.id,
            customer_name_snapshot=resolved_name,
            mobile_snapshot=mobile,
            booking_date=target_date,
            start_hour=hours[0],
            end_hour=hours[-1] + 1,
            slot_count=len(hours),
            status="confirmed",
            source="online",
            payment_status="pending_verification" if upi_required else "not_required",
            payment_provider="upi_qr" if upi_required else None,
            provider_order_id=clean_utr,
            payment_ref=payment_ref,
            total_amount_inr=total_amount_inr,
            advance_amount_inr=advance_amount_inr if upi_required else 0,
            original_amount_inr=original_amount_inr,
            discount_percent=discount_percent,
            discount_amount_inr=discount_amount_inr,
            discount_label=discount_label,
        )
        db.add(booking)
        db.flush()

        for hour in hours:
            db.add(
                BookingSlot(
                    booking_id=booking.id,
                    slot_date=target_date,
                    hour_of_day=hour,
                    is_active=True,
                )
            )

        for lock in locks:
            lock.released_at = current_utc
            lock.converted_booking_code = booking.booking_code

        db.commit()
        db.refresh(booking)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "Selected slot conflict detected. Please refresh availability.",
                "code": "SLOT_CONFLICT",
            },
        ) from exc

    return to_public_booking_response(booking, cfg.cancellation_cutoff_hours)


def get_public_booking_by_code(db: Session, booking_code: str) -> PublicBookingResponse:
    cfg = get_or_create_app_settings(db)
    code = booking_code.strip().upper()
    booking = db.scalar(select(Booking).where(Booking.booking_code == code))
    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Booking not found.", "code": "BOOKING_NOT_FOUND"},
        )
    return to_public_booking_response(booking, cfg.cancellation_cutoff_hours)


def lookup_public_booking(
    db: Session, booking_code: str, mobile_number: str
) -> PublicBookingResponse:
    try:
        mobile = normalize_mobile(mobile_number)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": str(exc), "code": "INVALID_MOBILE"},
        ) from exc

    cfg = get_or_create_app_settings(db)
    code = booking_code.strip().upper()
    booking = db.scalar(
        select(Booking).where(
            Booking.booking_code == code,
            Booking.mobile_snapshot == mobile,
        )
    )
    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "detail": "No booking matched that Booking ID and registered mobile number.",
                "code": "BOOKING_NOT_FOUND",
            },
        )
    return to_public_booking_response(booking, cfg.cancellation_cutoff_hours)


def cancel_public_booking(
    db: Session,
    booking_code: str,
    mobile_number: str,
    reason: str | None = None,
) -> PublicBookingResponse:
    try:
        mobile = normalize_mobile(mobile_number)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": str(exc), "code": "INVALID_MOBILE"},
        ) from exc

    cfg = get_or_create_app_settings(db)
    code = booking_code.strip().upper()
    booking = db.scalar(
        select(Booking)
        .options(selectinload(Booking.slots))
        .where(Booking.booking_code == code, Booking.mobile_snapshot == mobile)
    )
    if booking is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "detail": "No booking matched that Booking ID and registered mobile number.",
                "code": "BOOKING_NOT_FOUND",
            },
        )

    eligible, eligibility_reason = _compute_cancellation_eligibility(
        booking, cfg.cancellation_cutoff_hours
    )
    if not eligible:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"detail": eligibility_reason, "code": "CANCELLATION_NOT_ALLOWED"},
        )

    booking.status = "cancelled"
    booking.cancelled_at = now_utc()
    booking.cancellation_reason = (reason.strip() if reason and reason.strip() else "Cancelled by customer")
    for slot in booking.slots:
        slot.is_active = False

    record_audit_log(
        db,
        actor_type="customer",
        actor_id=booking.booking_code,
        action="customer_booking_cancel",
        entity_type="booking",
        entity_id=booking.booking_code,
        metadata={"reason": booking.cancellation_reason},
    )
    db.commit()
    db.refresh(booking)
    return to_public_booking_response(booking, cfg.cancellation_cutoff_hours)


def create_manual_booking(
    db: Session,
    payload: AdminManualBookingRequest,
    *,
    admin_id: uuid.UUID,
) -> Booking:
    try:
        mobile = normalize_mobile(payload.mobile_number)
        sorted_hours = validate_contiguous_hours(payload.hours)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": str(exc), "code": "INVALID_BOOKING_INPUT"},
        ) from exc

    cfg = get_or_create_app_settings(db)
    _validate_slots_within_schedule(cfg, payload.date, sorted_hours)

    try:
        acquire_slot_advisory_locks(db, payload.date, sorted_hours)
        current_utc = now_utc()
        release_expired_locks(db, current_utc)

        booked = db.scalars(
            select(BookingSlot.hour_of_day).where(
                BookingSlot.slot_date == payload.date,
                BookingSlot.hour_of_day.in_(sorted_hours),
                BookingSlot.is_active.is_(True),
            )
        ).all()
        if booked:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": f"Slot {format_hour_range(booked[0], booked[0] + 1)} is already booked.",
                    "code": "SLOT_ALREADY_BOOKED",
                },
            )

        blocked = db.scalars(
            select(BlockedSlot.hour_of_day).where(
                BlockedSlot.slot_date == payload.date,
                BlockedSlot.hour_of_day.in_(sorted_hours),
                BlockedSlot.is_active.is_(True),
            )
        ).all()
        if blocked:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": f"Slot {format_hour_range(blocked[0], blocked[0] + 1)} is blocked by administration.",
                    "code": "SLOT_BLOCKED",
                },
            )

        locked = db.scalars(
            select(SlotLock.hour_of_day).where(
                SlotLock.slot_date == payload.date,
                SlotLock.hour_of_day.in_(sorted_hours),
                SlotLock.released_at.is_(None),
            )
        ).all()
        if locked:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": f"Slot {format_hour_range(locked[0], locked[0] + 1)} is temporarily held by an online guest.",
                    "code": "SLOT_LOCKED",
                },
            )

        customer = _get_or_create_customer(db, mobile, payload.customer_name)
        booking_code = generate_booking_code(payload.date)
        while db.scalar(select(Booking.id).where(Booking.booking_code == booking_code)):
            booking_code = generate_booking_code(payload.date)

        date_discounts = list_active_discounts_for_date(db, payload.date)
        pricing = calculate_discounted_pricing(
            date_discounts,
            payload.date,
            sorted_hours,
            cfg.hourly_rate_inr,
            cfg.advance_percent,
        )
        booking = Booking(
            booking_code=booking_code,
            customer_id=customer.id,
            customer_name_snapshot=payload.customer_name.strip() if payload.customer_name and payload.customer_name.strip() else None,
            mobile_snapshot=mobile,
            booking_date=payload.date,
            start_hour=sorted_hours[0],
            end_hour=sorted_hours[-1] + 1,
            slot_count=len(sorted_hours),
            status="confirmed",
            source="admin_manual",
            payment_status="not_required",
            total_amount_inr=pricing.total_amount_inr,
            advance_amount_inr=0,
            original_amount_inr=pricing.original_amount_inr,
            discount_percent=pricing.discount_percent,
            discount_amount_inr=pricing.discount_amount_inr,
            discount_label=pricing.discount_label,
            created_by_admin_id=admin_id,
        )
        db.add(booking)
        db.flush()

        for hour in sorted_hours:
            db.add(
                BookingSlot(
                    booking_id=booking.id,
                    slot_date=payload.date,
                    hour_of_day=hour,
                    is_active=True,
                )
            )

        record_audit_log(
            db,
            actor_type="admin",
            actor_id=str(admin_id),
            action="manual_booking",
            entity_type="booking",
            entity_id=booking.booking_code,
            metadata={
                "date": payload.date.isoformat(),
                "hours": sorted_hours,
            },
        )
        db.commit()
        db.refresh(booking)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "Selected slot conflict detected.",
                "code": "SLOT_CONFLICT",
            },
        ) from exc

    return booking
