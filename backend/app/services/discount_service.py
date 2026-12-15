import uuid
from dataclasses import dataclass
from datetime import date

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.discount import Discount
from app.services.audit_service import record_audit_log
from app.utils.time import pad_hour, today_local


@dataclass(frozen=True)
class DiscountedPricing:
    original_amount_inr: int
    discount_percent: int
    discount_amount_inr: int
    total_amount_inr: int
    advance_amount_inr: int
    discount_label: str | None


def format_discount_time_window(start_hour: int | None, end_hour: int | None) -> str:
    if start_hour is None or end_hour is None:
        return "All Day"
    return f"{pad_hour(start_hour)} – {pad_hour(end_hour)}"


def list_all_discounts(db: Session) -> list[Discount]:
    return list(
        db.scalars(
            select(Discount).order_by(
                Discount.is_active.desc(),
                Discount.start_date.asc(),
                Discount.discount_percent.desc(),
            )
        ).all()
    )


def list_public_active_discounts(db: Session, *, from_date: date | None = None) -> list[Discount]:
    """Return active discounts that are live today or scheduled for upcoming dates."""
    ref_date = from_date or today_local()
    return list(
        db.scalars(
            select(Discount)
            .where(Discount.is_active.is_(True), Discount.end_date >= ref_date)
            .order_by(Discount.start_date.asc(), Discount.discount_percent.desc())
        ).all()
    )


def list_active_discounts_for_date(db: Session, target_date: date) -> list[Discount]:
    return list(
        db.scalars(
            select(Discount)
            .where(
                Discount.is_active.is_(True),
                Discount.start_date <= target_date,
                Discount.end_date >= target_date,
            )
            .order_by(Discount.discount_percent.desc(), Discount.created_at.desc())
        ).all()
    )


def find_best_discount_for_slot(
    discounts: list[Discount],
    target_date: date,
    hour: int,
) -> Discount | None:
    """Pick the highest-percentage active discount matching (target_date, hour)."""
    best: Discount | None = None
    for disc in discounts:
        if not disc.is_active:
            continue
        if not (disc.start_date <= target_date <= disc.end_date):
            continue
        if disc.start_hour is not None and disc.end_hour is not None:
            if not (disc.start_hour <= hour < disc.end_hour):
                continue
        if best is None or disc.discount_percent > best.discount_percent:
            best = disc
    return best


def calculate_discounted_pricing(
    discounts: list[Discount],
    target_date: date,
    hours: list[int],
    hourly_rate_inr: int,
    advance_percent: int,
) -> DiscountedPricing:
    """Compute original total, per-hour discount total, discounted total, and 20% advance on discounted total."""
    safe_rate = max(0, hourly_rate_inr)
    safe_adv_pct = max(0, min(100, advance_percent))
    original_total = len(hours) * safe_rate

    discount_amount = 0
    matched_percents: list[int] = []
    matched_labels: list[str] = []

    for hour in hours:
        best = find_best_discount_for_slot(discounts, target_date, hour)
        if best is not None and safe_rate > 0:
            discount_amount += (safe_rate * best.discount_percent + 50) // 100
            matched_percents.append(best.discount_percent)
            if best.name not in matched_labels:
                matched_labels.append(best.name)

    discount_amount = min(original_total, discount_amount)
    final_total = max(0, original_total - discount_amount)
    advance_amount = (final_total * safe_adv_pct + 50) // 100

    if not matched_percents or original_total <= 0:
        eff_pct = 0
    elif len(set(matched_percents)) == 1 and len(matched_percents) == len(hours):
        eff_pct = matched_percents[0]
    else:
        eff_pct = min(100, (discount_amount * 100 + original_total // 2) // original_total)

    label = ", ".join(matched_labels)[:120] if matched_labels else None
    return DiscountedPricing(
        original_amount_inr=original_total,
        discount_percent=eff_pct,
        discount_amount_inr=discount_amount,
        total_amount_inr=final_total,
        advance_amount_inr=advance_amount,
        discount_label=label,
    )


def create_discount(
    db: Session,
    *,
    name: str,
    discount_percent: int,
    start_date: date,
    end_date: date,
    start_hour: int | None,
    end_hour: int | None,
    is_active: bool,
    admin_id: uuid.UUID,
) -> Discount:
    clean_name = name.strip()
    if len(clean_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Offer name must be at least 2 characters.", "code": "INVALID_DISCOUNT"},
        )
    if end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "End date cannot be earlier than start date.", "code": "INVALID_DATE_RANGE"},
        )
    if (start_hour is None) != (end_hour is None):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Specify both start and end hours, or leave both blank for all day.", "code": "INVALID_HOUR_WINDOW"},
        )
    if start_hour is not None and end_hour is not None and end_hour <= start_hour:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={"detail": "Discount end hour must be later than start hour.", "code": "INVALID_HOUR_WINDOW"},
        )

    disc = Discount(
        name=clean_name,
        discount_percent=discount_percent,
        start_date=start_date,
        end_date=end_date,
        start_hour=start_hour,
        end_hour=end_hour,
        is_active=is_active,
        created_by_admin_id=admin_id,
    )
    db.add(disc)
    db.flush()

    record_audit_log(
        db,
        actor_type="admin",
        actor_id=str(admin_id),
        action="discount_created",
        entity_type="discount",
        entity_id=str(disc.id),
        metadata={
            "name": disc.name,
            "discount_percent": disc.discount_percent,
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "start_hour": start_hour,
            "end_hour": end_hour,
        },
    )
    db.commit()
    db.refresh(disc)
    return disc


def update_discount_status(
    db: Session,
    discount_id: str,
    *,
    is_active: bool,
    admin_id: uuid.UUID,
) -> Discount:
    try:
        uid = uuid.UUID(discount_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid discount ID.", "code": "INVALID_DISCOUNT_ID"},
        ) from exc

    disc = db.get(Discount, uid)
    if disc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Discount not found.", "code": "DISCOUNT_NOT_FOUND"},
        )

    disc.is_active = is_active
    record_audit_log(
        db,
        actor_type="admin",
        actor_id=str(admin_id),
        action="discount_status_update",
        entity_type="discount",
        entity_id=str(disc.id),
        metadata={"name": disc.name, "is_active": is_active},
    )
    db.commit()
    db.refresh(disc)
    return disc


def delete_discount(
    db: Session,
    discount_id: str,
    *,
    admin_id: uuid.UUID,
) -> None:
    try:
        uid = uuid.UUID(discount_id)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"detail": "Invalid discount ID.", "code": "INVALID_DISCOUNT_ID"},
        ) from exc

    disc = db.get(Discount, uid)
    if disc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"detail": "Discount not found.", "code": "DISCOUNT_NOT_FOUND"},
        )

    name = disc.name
    db.delete(disc)
    record_audit_log(
        db,
        actor_type="admin",
        actor_id=str(admin_id),
        action="discount_deleted",
        entity_type="discount",
        entity_id=discount_id,
        metadata={"name": name},
    )
    db.commit()
