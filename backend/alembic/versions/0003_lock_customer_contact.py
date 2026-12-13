"""Add customer contact and conversion tracking to slot_locks

Revision ID: 0003_lock_customer_contact
Revises: 0002_upi_advance_payment
Create Date: 2026-12-14

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_lock_customer_contact"
down_revision: Union[str, None] = "0002_upi_advance_payment"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("slot_locks", sa.Column("customer_name", sa.String(length=120), nullable=True))
    op.add_column("slot_locks", sa.Column("mobile_number", sa.String(length=15), nullable=True))
    op.add_column(
        "slot_locks",
        sa.Column("converted_booking_code", sa.String(length=24), nullable=True),
    )
    op.create_index("ix_slot_locks_mobile_number", "slot_locks", ["mobile_number"])


def downgrade() -> None:
    op.drop_index("ix_slot_locks_mobile_number", table_name="slot_locks")
    op.drop_column("slot_locks", "converted_booking_code")
    op.drop_column("slot_locks", "mobile_number")
    op.drop_column("slot_locks", "customer_name")
