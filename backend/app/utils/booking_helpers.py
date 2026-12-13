import re
import secrets
from datetime import date
from urllib.parse import urlencode

from sqlalchemy import text
from sqlalchemy.orm import Session


def normalize_mobile(raw: str) -> str:
    digits = re.sub(r"\D", "", raw.strip())
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if not re.fullmatch(r"[0-9]{10}", digits):
        raise ValueError("Mobile number must be a valid 10-digit number.")
    return digits


def mask_mobile(mobile: str) -> str:
    digits = re.sub(r"\D", "", mobile)
    if len(digits) < 4:
        return "••••"
    return f"+91 ••••••{digits[-4:]}"


def generate_booking_code(booking_date: date) -> str:
    suffix = secrets.token_hex(3).upper()
    return f"TT-{booking_date.strftime('%Y%m%d')}-{suffix}"


def generate_payment_ref() -> str:
    """Short unique payment reference embedded in UPI note (tn/tr) to match payments to bookings."""
    return f"TTPAY-{secrets.token_hex(3).upper()}"


def calculate_booking_amounts(
    slot_count: int,
    hourly_rate_inr: int,
    advance_percent: int,
) -> tuple[int, int]:
    """Return (total_amount_inr, advance_amount_inr) using rounded integer rupees."""
    safe_rate = max(0, hourly_rate_inr)
    safe_pct = max(0, min(100, advance_percent))
    total_amount = max(0, slot_count) * safe_rate
    advance_amount = (total_amount * safe_pct + 50) // 100
    return total_amount, advance_amount


def build_upi_uri(
    upi_id: str,
    payee_name: str,
    amount_inr: int,
    payment_ref: str,
) -> str:
    """Build an NPCI-compatible UPI deep-link URI for QR and app redirect."""
    clean_upi = upi_id.strip()
    if not clean_upi or amount_inr <= 0:
        return ""
    params = urlencode(
        {
            "pa": clean_upi,
            "pn": payee_name.strip() or "Tecton Turf",
            "am": f"{amount_inr:.2f}",
            "cu": "INR",
            "tn": payment_ref,
            "tr": payment_ref,
        }
    )
    return f"upi://pay?{params}"


def normalize_utr(raw: str) -> str:
    """Validate and normalize a UPI UTR / transaction reference."""
    cleaned = re.sub(r"[^A-Za-z0-9]", "", raw.strip()).upper()
    if len(cleaned) < 6 or len(cleaned) > 35:
        raise ValueError("Enter a valid UPI UTR / Transaction ID (6–35 alphanumeric characters).")
    return cleaned


def validate_contiguous_hours(hours: list[int]) -> list[int]:
    if not hours:
        raise ValueError("At least one 1-hour slot must be selected.")
    unique_sorted = sorted(set(hours))
    if len(unique_sorted) != len(hours):
        raise ValueError("Duplicate slot hours are not permitted.")
    for h in unique_sorted:
        if h < 0 or h > 23:
            raise ValueError("Slot hour must be between 0 and 23.")
    for idx in range(1, len(unique_sorted)):
        if unique_sorted[idx] != unique_sorted[idx - 1] + 1:
            raise ValueError("Selected slots must be consecutive one-hour blocks.")
    return unique_sorted


def acquire_slot_advisory_locks(db: Session, slot_date: date, hours: list[int]) -> None:
    """
    Acquire deterministic PostgreSQL transaction-scoped advisory locks ordered by
    (slot_date, hour_of_day) to serialize overlapping slot mutations without deadlocks.
    """
    bind = db.get_bind()
    if bind is not None and bind.dialect.name == "postgresql":
        for hour in sorted(set(hours)):
            lock_key = f"tecton_slot:{slot_date.isoformat()}:{hour}"
            db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:k))"), {"k": lock_key})
