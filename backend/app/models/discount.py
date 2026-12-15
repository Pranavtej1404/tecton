import uuid
from datetime import date

from sqlalchemy import Boolean, CheckConstraint, Date, ForeignKey, Index, SmallInteger, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin


class Discount(TimestampMixin, Base):
    """Admin-configured promotional discount active across a date range and optional hour window."""

    __tablename__ = "discounts"
    __table_args__ = (
        CheckConstraint("discount_percent >= 1 AND discount_percent <= 100", name="ck_discount_percent_range"),
        CheckConstraint("end_date >= start_date", name="ck_discount_valid_date_range"),
        CheckConstraint(
            "(start_hour IS NULL AND end_hour IS NULL) OR "
            "(start_hour IS NOT NULL AND end_hour IS NOT NULL AND start_hour >= 0 AND start_hour <= 23 "
            "AND end_hour >= 1 AND end_hour <= 24 AND end_hour > start_hour)",
            name="ck_discount_valid_hour_window",
        ),
        Index("ix_discounts_active_dates", "is_active", "start_date", "end_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    discount_percent: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    start_hour: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    end_hour: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_by_admin_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("admin_users.id", ondelete="SET NULL"), nullable=True
    )
