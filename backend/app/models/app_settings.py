from datetime import datetime
from typing import Any

from sqlalchemy import JSON, CheckConstraint, DateTime, Integer, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


def default_operating_days() -> list[str]:
    return ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def default_facility_notes() -> dict[str, str]:
    return {
        "lighting": "[Configurable facility note — lighting details]",
        "pitch": "[Configurable facility note — pitch & equipment]",
        "dugout": "[Configurable facility note — seating & parking]",
    }


class AppSettings(Base):
    """Singleton club configuration row (id = 1)."""

    __tablename__ = "app_settings"
    __table_args__ = (
        CheckConstraint("slot_duration_minutes = 60", name="slot_duration_fixed_60"),
        CheckConstraint("temp_lock_minutes >= 2 AND temp_lock_minutes <= 30", name="temp_lock_range"),
        CheckConstraint(
            "cancellation_cutoff_hours >= 1 AND cancellation_cutoff_hours <= 48",
            name="cutoff_range",
        ),
        CheckConstraint("hourly_rate_inr >= 0", name="hourly_rate_non_negative"),
        CheckConstraint("advance_percent >= 0 AND advance_percent <= 100", name="advance_percent_range"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    turf_name: Mapped[str] = mapped_column(String(100), nullable=False, default="Tecton Turf")
    venue_address: Mapped[str] = mapped_column(
        String(255),
        nullable=False,
        default="[Venue Address Placeholder — Configure in Admin Settings]",
    )
    contact_number: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="[Editable Contact Number]",
    )
    opening_time: Mapped[str] = mapped_column(String(5), nullable=False, default="06:00")
    closing_time: Mapped[str] = mapped_column(String(5), nullable=False, default="23:00")
    operating_days: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        nullable=False,
        default=default_operating_days,
    )
    slot_duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    temp_lock_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    cancellation_cutoff_hours: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    hourly_rate_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=1000)
    advance_percent: Mapped[int] = mapped_column(Integer, nullable=False, default=20)
    surface_spec: Mapped[str] = mapped_column(
        String(120),
        nullable=False,
        default="FIFA Certified Turf",
    )
    turf_dimensions: Mapped[str] = mapped_column(
        String(80),
        nullable=False,
        default="80 × 40 ft (3,200 sq ft)",
    )
    facility_notes: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        nullable=False,
        default=default_facility_notes,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
