import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Integer, SmallInteger, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin


class Booking(TimestampMixin, Base):
    __tablename__ = "bookings"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    booking_code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    customer_id: Mapped[uuid.UUID] = mapped_column(
        Uuid, ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    customer_name_snapshot: Mapped[str | None] = mapped_column(String(120), nullable=True)
    mobile_snapshot: Mapped[str] = mapped_column(String(15), nullable=False, index=True)

    booking_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_hour: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    end_hour: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    slot_count: Mapped[int] = mapped_column(SmallInteger, nullable=False)

    # confirmed | cancelled | completed | expired | no_show
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="confirmed", index=True)
    # online | admin_manual
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="online", index=True)

    # Payment & UPI advance tracking
    payment_status: Mapped[str] = mapped_column(String(24), nullable=False, default="not_required")
    payment_provider: Mapped[str | None] = mapped_column(String(32), nullable=True)
    provider_order_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    payment_ref: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    total_amount_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    advance_amount_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    original_amount_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    discount_percent: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    discount_amount_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    discount_label: Mapped[str | None] = mapped_column(String(120), nullable=True)

    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    cancellation_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_by_admin_id: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("admin_users.id", ondelete="SET NULL"), nullable=True
    )

    customer = relationship("Customer", back_populates="bookings")
    slots = relationship(
        "BookingSlot",
        back_populates="booking",
        cascade="all, delete-orphan",
        order_by="BookingSlot.hour_of_day",
    )
