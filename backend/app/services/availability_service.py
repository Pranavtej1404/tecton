import secrets
import uuid
from datetime import date, datetime, timedelta

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.app_settings import AppSettings
from app.models.blocked_slot import BlockedSlot
from app.models.booking import Booking
from app.models.booking_slot import BookingSlot
from app.models.slot_lock import SlotLock
from app.schemas.admin import AdminCalendarResponse, AdminCalendarSlotItem
from app.schemas.public import AvailabilityResponse, LockResponse, PublicSlotItem
from app.services.discount_service import (
    calculate_discounted_pricing,
    find_best_discount_for_slot,
    list_active_discounts_for_date,
)
from app.services.settings_service import get_or_create_app_settings
from app.utils.booking_helpers import (
    acquire_slot_advisory_locks,
    build_upi_uri,
    calculate_booking_amounts,
    generate_payment_ref,
    normalize_mobile,
    validate_contiguous_hours,
)
from app.utils.time import (
    ensure_utc,
    format_hour_range,
    get_app_tz,
    is_slot_in_past,
    now_local,
    now_utc,
    parse_hhmm_hour,
    weekday_key_for_date,
)


def release_expired_locks(db: Session, current_utc: datetime | None = None) -> None:
    """Mark any expired active locks as released so slots become available again."""
    ref = current_utc or now_utc()
    db.execute(
        update(SlotLock)
        .where(SlotLock.released_at.is_(None), SlotLock.expires_at <= ref)
        .values(released_at=ref)
        .execution_options(synchronize_session=False)
    )


def _operating_hours_range(cfg: AppSettings) -> tuple[int, int]:
    return parse_hhmm_hour(cfg.opening_time), parse_hhmm_hour(cfg.closing_time)


def _validate_slots_within_schedule(
    cfg: AppSettings,
    target_date: date,
    hours: list[int],
) -> None:
    day_key = weekday_key_for_date(target_date)
    if day_key not in cfg.operating_days:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": f"Turf is closed on {day_key.upper()}.", "code": "CLOSED_DAY"},
        )

    open_h, close_h = _operating_hours_range(cfg)
    ref_local = now_local()
    for hour in hours:
        if hour < open_h or hour >= close_h:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "detail": f"Slot {hour:02d}:00 is outside operating hours ({cfg.opening_time}–{cfg.closing_time}).",
                    "code": "OUTSIDE_OPERATING_HOURS",
                },
            )
        if is_slot_in_past(target_date, hour, ref_local):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "detail": f"Cannot reserve past slot {format_hour_range(hour, hour + 1)}.",
                    "code": "PAST_SLOT",
                },
            )


def get_public_availability(db: Session, target_date: date) -> AvailabilityResponse:
    cfg = get_or_create_app_settings(db)
    release_expired_locks(db)
    db.commit()

    open_h, close_h = _operating_hours_range(cfg)
    day_key = weekday_key_for_date(target_date)
    is_open = day_key in cfg.operating_days
    ref_local = now_local()
    date_discounts = list_active_discounts_for_date(db, target_date)
    base_rate = max(0, cfg.hourly_rate_inr)

    active_booked_hours = set(
        db.scalars(
            select(BookingSlot.hour_of_day).where(
                BookingSlot.slot_date == target_date,
                BookingSlot.is_active.is_(True),
            )
        ).all()
    )
    active_blocked_hours = set(
        db.scalars(
            select(BlockedSlot.hour_of_day).where(
                BlockedSlot.slot_date == target_date,
                BlockedSlot.is_active.is_(True),
            )
        ).all()
    )
    active_locked_hours = set(
        db.scalars(
            select(SlotLock.hour_of_day).where(
                SlotLock.slot_date == target_date,
                SlotLock.released_at.is_(None),
            )
        ).all()
    )

    slots: list[PublicSlotItem] = []
    for hour in range(open_h, close_h):
        past = is_slot_in_past(target_date, hour, ref_local)
        if not is_open:
            state = "blocked"
            selectable = False
        elif hour in active_booked_hours:
            state = "booked"
            selectable = False
        elif hour in active_blocked_hours:
            state = "blocked"
            selectable = False
        elif hour in active_locked_hours:
            state = "locked"
            selectable = False
        elif past:
            state = "blocked"
            selectable = False
        else:
            state = "available"
            selectable = True

        best_disc = find_best_discount_for_slot(date_discounts, target_date, hour)
        disc_pct = best_disc.discount_percent if best_disc is not None else 0
        disc_amt = (base_rate * disc_pct + 50) // 100 if base_rate > 0 and disc_pct > 0 else 0
        eff_price = max(0, base_rate - disc_amt)

        slots.append(
            PublicSlotItem(
                hour=hour,
                label=format_hour_range(hour, hour + 1),
                state=state,
                is_past=past,
                is_selectable=selectable,
                base_price_inr=base_rate,
                discount_percent=disc_pct,
                effective_price_inr=eff_price,
                discount_label=best_disc.name if best_disc is not None else None,
            )
        )

    return AvailabilityResponse(
        date=target_date,
        is_operating_day=is_open,
        opening_time=cfg.opening_time,
        closing_time=cfg.closing_time,
        slot_duration_minutes=cfg.slot_duration_minutes,
        timezone="Asia/Kolkata",
        slots=slots,
    )


def create_slot_lock(
    db: Session,
    target_date: date,
    hours: list[int],
    customer_name: str | None = None,
    mobile_number: str | None = None,
) -> LockResponse:
    try:
        sorted_hours = validate_contiguous_hours(hours)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": str(exc), "code": "INVALID_SLOT_SELECTION"},
        ) from exc

    cfg = get_or_create_app_settings(db)
    _validate_slots_within_schedule(cfg, target_date, sorted_hours)

    date_discounts = list_active_discounts_for_date(db, target_date)
    pricing = calculate_discounted_pricing(
        date_discounts,
        target_date,
        sorted_hours,
        cfg.hourly_rate_inr,
        cfg.advance_percent,
    )
    total_amount_inr = pricing.total_amount_inr
    advance_amount_inr = pricing.advance_amount_inr
    upi_required = bool(settings.UPI_ID.strip() and advance_amount_inr > 0)

    clean_name = customer_name.strip() if customer_name and customer_name.strip() else None
    clean_mobile: str | None = None
    if mobile_number and mobile_number.strip():
        try:
            clean_mobile = normalize_mobile(mobile_number)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={"detail": str(exc), "code": "INVALID_MOBILE"},
            ) from exc

    if upi_required:
        if not clean_name or len(clean_name) < 2:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "detail": "Please enter your name before holding slots for UPI payment.",
                    "code": "CUSTOMER_NAME_REQUIRED",
                },
            )
        if not clean_mobile:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "detail": "Please enter a valid 10-digit mobile number before holding slots for UPI payment.",
                    "code": "MOBILE_REQUIRED",
                },
            )

    try:
        acquire_slot_advisory_locks(db, target_date, sorted_hours)
        current_utc = now_utc()
        release_expired_locks(db, current_utc)

        booked = db.scalars(
            select(BookingSlot.hour_of_day).where(
                BookingSlot.slot_date == target_date,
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
                BlockedSlot.slot_date == target_date,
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
                SlotLock.slot_date == target_date,
                SlotLock.hour_of_day.in_(sorted_hours),
                SlotLock.released_at.is_(None),
            )
        ).all()
        if locked:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": f"Slot {format_hour_range(locked[0], locked[0] + 1)} is temporarily held by another guest.",
                    "code": "SLOT_LOCKED",
                },
            )

        lock_group_id = uuid.uuid4()
        lock_token = secrets.token_urlsafe(24)
        payment_ref = generate_payment_ref()
        ttl_seconds = cfg.temp_lock_minutes * 60
        expires_at = current_utc + timedelta(seconds=ttl_seconds)

        for hour in sorted_hours:
            db.add(
                SlotLock(
                    lock_group_id=lock_group_id,
                    lock_token=lock_token,
                    payment_ref=payment_ref,
                    customer_name=clean_name,
                    mobile_number=clean_mobile,
                    original_amount_inr=pricing.original_amount_inr,
                    discount_percent=pricing.discount_percent,
                    discount_amount_inr=pricing.discount_amount_inr,
                    discount_label=pricing.discount_label,
                    slot_date=target_date,
                    hour_of_day=hour,
                    expires_at=expires_at,
                )
            )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "One or more selected slots were just reserved by another guest.",
                "code": "SLOT_CONFLICT",
            },
        ) from exc

    clean_upi = settings.UPI_ID.strip()
    payee_name = settings.UPI_PAYEE_NAME.strip() or cfg.turf_name
    upi_uri = build_upi_uri(clean_upi, payee_name, advance_amount_inr, payment_ref)

    return LockResponse(
        lock_group_id=str(lock_group_id),
        lock_token=lock_token,
        date=target_date,
        hours=sorted_hours,
        expires_at=ensure_utc(expires_at),
        ttl_seconds=ttl_seconds,
        customer_name=clean_name,
        mobile_number=clean_mobile,
        hourly_rate_inr=cfg.hourly_rate_inr,
        original_amount_inr=pricing.original_amount_inr,
        discount_percent=pricing.discount_percent,
        discount_amount_inr=pricing.discount_amount_inr,
        discount_label=pricing.discount_label,
        total_amount_inr=total_amount_inr,
        advance_percent=cfg.advance_percent,
        advance_amount_inr=advance_amount_inr,
        payment_ref=payment_ref,
        upi_id=clean_upi,
        upi_payee_name=payee_name,
        upi_uri=upi_uri,
    )


def release_slot_lock(db: Session, lock_group_id: str, lock_token: str) -> None:
    try:
        group_uuid = uuid.UUID(lock_group_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid lock identifier.", "code": "INVALID_LOCK_ID"},
        ) from exc

    locks = db.scalars(
        select(SlotLock).where(
            SlotLock.lock_group_id == group_uuid,
            SlotLock.released_at.is_(None),
        )
    ).all()

    if not locks:
        return

    if not secrets.compare_digest(locks[0].lock_token, lock_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Lock token mismatch.", "code": "INVALID_LOCK_TOKEN"},
        )

    current_utc = now_utc()
    for lock in locks:
        lock.released_at = current_utc
    db.commit()


def get_admin_calendar(db: Session, target_date: date) -> AdminCalendarResponse:
    cfg = get_or_create_app_settings(db)
    release_expired_locks(db)
    db.commit()

    open_h, close_h = _operating_hours_range(cfg)
    day_key = weekday_key_for_date(target_date)
    is_open = day_key in cfg.operating_days

    active_slot_rows = db.execute(
        select(BookingSlot.hour_of_day, Booking.booking_code, Booking.customer_name_snapshot)
        .join(Booking, Booking.id == BookingSlot.booking_id)
        .where(BookingSlot.slot_date == target_date, BookingSlot.is_active.is_(True))
    ).all()
    booked_map = {
        row[0]: (row[1], row[2] or "Guest Player") for row in active_slot_rows
    }

    cancelled_hours = set(
        db.scalars(
            select(BookingSlot.hour_of_day)
            .join(Booking, Booking.id == BookingSlot.booking_id)
            .where(
                BookingSlot.slot_date == target_date,
                BookingSlot.is_active.is_(False),
                Booking.status.in_(["cancelled", "expired", "no_show"]),
            )
        ).all()
    )

    blocked_rows = db.execute(
        select(BlockedSlot.hour_of_day, BlockedSlot.reason).where(
            BlockedSlot.slot_date == target_date,
            BlockedSlot.is_active.is_(True),
        )
    ).all()
    blocked_map = {row[0]: row[1] for row in blocked_rows}

    locked_rows = db.execute(
        select(
            SlotLock.hour_of_day,
            SlotLock.lock_group_id,
            SlotLock.payment_ref,
            SlotLock.expires_at,
            SlotLock.customer_name,
            SlotLock.mobile_number,
        ).where(
            SlotLock.slot_date == target_date,
            SlotLock.released_at.is_(None),
        )
    ).all()
    locked_map = {
        row[0]: (str(row[1]), row[2], row[3], row[4], row[5]) for row in locked_rows
    }

    items: list[AdminCalendarSlotItem] = []
    for hour in range(open_h, close_h):
        if hour in booked_map:
            code, cname = booked_map[hour]
            items.append(
                AdminCalendarSlotItem(
                    hour=hour,
                    label=format_hour_range(hour, hour + 1),
                    state="booked",
                    booking_code=code,
                    customer_name=cname,
                    note=f"{code} · {cname}",
                )
            )
        elif hour in blocked_map:
            items.append(
                AdminCalendarSlotItem(
                    hour=hour,
                    label=format_hour_range(hour, hour + 1),
                    state="blocked",
                    note=blocked_map[hour] or "Admin blocked",
                )
            )
        elif hour in locked_map:
            lock_group_id, payment_ref, expires_at, lock_cname, lock_mobile = locked_map[hour]
            local_expiry = ensure_utc(expires_at).astimezone(get_app_tz()).strftime("%H:%M")
            contact_part = " · ".join(p for p in (lock_cname, lock_mobile) if p)
            parts = [p for p in (payment_ref, contact_part, f"Temp hold (expires {local_expiry})") if p]
            items.append(
                AdminCalendarSlotItem(
                    hour=hour,
                    label=format_hour_range(hour, hour + 1),
                    state="locked",
                    customer_name=lock_cname,
                    lock_group_id=lock_group_id,
                    payment_ref=payment_ref,
                    expires_at=ensure_utc(expires_at),
                    note=" · ".join(parts),
                )
            )
        elif hour in cancelled_hours:
            items.append(
                AdminCalendarSlotItem(
                    hour=hour,
                    label=format_hour_range(hour, hour + 1),
                    state="cancelled_open",
                    note="Previously cancelled/released; open for booking",
                )
            )
        else:
            items.append(
                AdminCalendarSlotItem(
                    hour=hour,
                    label=format_hour_range(hour, hour + 1),
                    state="available",
                    note="Open for online or manual booking" if is_open else "Closed operating day",
                )
            )

    return AdminCalendarResponse(date=target_date, is_operating_day=is_open, slots=items)
