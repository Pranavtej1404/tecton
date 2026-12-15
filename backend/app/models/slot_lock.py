import uuid
from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, Index, Integer, SmallInteger, String, Uuid, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class SlotLock(Base):
    """
    Server-side temporary hold on an hourly slot before booking confirmation.
    Expired locks are automatically marked released before availability/lock writes.
    """

    __tablename__ = "slot_locks"
    __table_args__ = (
        CheckConstraint("hour_of_day >= 0 AND hour_of_day <= 23", name="valid_lock_hour"),
        Index(
            "uq_active_slot_lock",
            "slot_date",
            "hour_of_day",
            unique=True,
            postgresql_where=text("released_at IS NULL"),
            sqlite_where=text("released_at IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    lock_group_id: Mapped[uuid.UUID] = mapped_column(Uuid, nullable=False, index=True)
    lock_token: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    payment_ref: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    customer_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    mobile_number: Mapped[str | None] = mapped_column(String(15), nullable=True, index=True)
    converted_booking_code: Mapped[str | None] = mapped_column(String(24), nullable=True)
    original_amount_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    discount_percent: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    discount_amount_inr: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    discount_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    slot_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    hour_of_day: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, index=True)
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
