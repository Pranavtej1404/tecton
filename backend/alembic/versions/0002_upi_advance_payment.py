"""Add UPI advance payment fields and pricing columns

Revision ID: 0002_upi_advance_payment
Revises: 0001_initial_schema
Create Date: 2026-12-14

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_upi_advance_payment"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "app_settings",
        sa.Column("hourly_rate_inr", sa.Integer(), nullable=False, server_default="1000"),
    )
    op.add_column(
        "app_settings",
        sa.Column("advance_percent", sa.Integer(), nullable=False, server_default="20"),
    )
    op.create_check_constraint(
        "ck_app_settings_hourly_rate_non_negative",
        "app_settings",
        "hourly_rate_inr >= 0",
    )
    op.create_check_constraint(
        "ck_app_settings_advance_percent_range",
        "app_settings",
        "advance_percent >= 0 AND advance_percent <= 100",
    )

    op.add_column(
        "slot_locks",
        sa.Column("payment_ref", sa.String(length=32), nullable=True),
    )
    op.create_index(op.f("ix_slot_locks_payment_ref"), "slot_locks", ["payment_ref"], unique=False)

    op.add_column(
        "bookings",
        sa.Column("payment_ref", sa.String(length=32), nullable=True),
    )
    op.add_column(
        "bookings",
        sa.Column("total_amount_inr", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "bookings",
        sa.Column("advance_amount_inr", sa.Integer(), nullable=False, server_default="0"),
    )
    op.create_index(op.f("ix_bookings_payment_ref"), "bookings", ["payment_ref"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_bookings_payment_ref"), table_name="bookings")
    op.drop_column("bookings", "advance_amount_inr")
    op.drop_column("bookings", "total_amount_inr")
    op.drop_column("bookings", "payment_ref")

    op.drop_index(op.f("ix_slot_locks_payment_ref"), table_name="slot_locks")
    op.drop_column("slot_locks", "payment_ref")

    op.drop_constraint("ck_app_settings_advance_percent_range", "app_settings", type_="check")
    op.drop_constraint("ck_app_settings_hourly_rate_non_negative", "app_settings", type_="check")
    op.drop_column("app_settings", "advance_percent")
    op.drop_column("app_settings", "hourly_rate_inr")
