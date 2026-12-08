import uuid
from datetime import datetime

from sqlalchemy import DateTime, Index, String, Uuid, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base


class Customer(Base):
    """
    Guest customer contact record.
    Kept separate from individual bookings and extensible for future auth providers.
    """

    __tablename__ = "customers"
    __table_args__ = (
        Index(
            "uq_customers_external_auth",
            "external_auth_provider",
            "external_auth_id",
            unique=True,
            postgresql_where=text(
                "external_auth_provider IS NOT NULL AND external_auth_id IS NOT NULL"
            ),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    mobile_number: Mapped[str] = mapped_column(String(15), unique=True, index=True, nullable=False)
    name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    external_auth_provider: Mapped[str | None] = mapped_column(String(50), nullable=True)
    external_auth_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    bookings = relationship("Booking", back_populates="customer")
