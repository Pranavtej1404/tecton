"""Add scheduled discounts table and booking/lock discount snapshots

Revision ID: 0004_slot_discounts
Revises: 0003_lock_customer_contact
Create Date: 2026-12-15

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004_slot_discounts"
down_revision: Union[str, None] = "0003_lock_customer_contact"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "discounts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("discount_percent", sa.SmallInteger(), nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("end_date", sa.Date(), nullable=False),
        sa.Column("start_hour", sa.SmallInteger(), nullable=True),
        sa.Column("end_hour", sa.SmallInteger(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_by_admin_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["created_by_admin_id"], ["admin_users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("discount_percent >= 1 AND discount_percent <= 100", name="ck_discount_percent_range"),
        sa.CheckConstraint("end_date >= start_date", name="ck_discount_valid_date_range"),
        sa.CheckConstraint(
            "(start_hour IS NULL AND end_hour IS NULL) OR "
            "(start_hour IS NOT NULL AND end_hour IS NOT NULL AND start_hour >= 0 AND start_hour <= 23 "
            "AND end_hour >= 1 AND end_hour <= 24 AND end_hour > start_hour)",
            name="ck_discount_valid_hour_window",
        ),
    )
    op.create_index("ix_discounts_active_dates", "discounts", ["is_active", "start_date", "end_date"])

    for table_name in ("bookings", "slot_locks"):
        op.add_column(
            table_name,
            sa.Column("original_amount_inr", sa.Integer(), nullable=False, server_default="0"),
        )
        op.add_column(
            table_name,
            sa.Column("discount_percent", sa.SmallInteger(), nullable=False, server_default="0"),
        )
        op.add_column(
            table_name,
            sa.Column("discount_amount_inr", sa.Integer(), nullable=False, server_default="0"),
        )
        op.add_column(
            table_name,
            sa.Column("discount_label", sa.String(length=120), nullable=True),
        )


def downgrade() -> None:
    for table_name in ("slot_locks", "bookings"):
        op.drop_column(table_name, "discount_label")
        op.drop_column(table_name, "discount_amount_inr")
        op.drop_column(table_name, "discount_percent")
        op.drop_column(table_name, "original_amount_inr")

    op.drop_index("ix_discounts_active_dates", table_name="discounts")
    op.drop_table("discounts")
