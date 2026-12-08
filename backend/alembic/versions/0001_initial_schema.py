"""Initial Tecton Turf PostgreSQL schema

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-08

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "admin_users",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("username", sa.String(length=64), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_admin_users")),
    )
    op.create_index(op.f("ix_admin_users_username"), "admin_users", ["username"], unique=True)
    op.create_index(op.f("ix_admin_users_email"), "admin_users", ["email"], unique=True)

    op.create_table(
        "customers",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("mobile_number", sa.String(length=15), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=True),
        sa.Column("external_auth_provider", sa.String(length=50), nullable=True),
        sa.Column("external_auth_id", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_customers")),
    )
    op.create_index(op.f("ix_customers_mobile_number"), "customers", ["mobile_number"], unique=True)
    op.create_index(
        "uq_customers_external_auth",
        "customers",
        ["external_auth_provider", "external_auth_id"],
        unique=True,
        postgresql_where=sa.text("external_auth_provider IS NOT NULL AND external_auth_id IS NOT NULL"),
    )

    op.create_table(
        "app_settings",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("turf_name", sa.String(length=100), nullable=False),
        sa.Column("venue_address", sa.String(length=255), nullable=False),
        sa.Column("contact_number", sa.String(length=40), nullable=False),
        sa.Column("opening_time", sa.String(length=5), nullable=False),
        sa.Column("closing_time", sa.String(length=5), nullable=False),
        sa.Column(
            "operating_days",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column("slot_duration_minutes", sa.Integer(), nullable=False),
        sa.Column("temp_lock_minutes", sa.Integer(), nullable=False),
        sa.Column("cancellation_cutoff_hours", sa.Integer(), nullable=False),
        sa.Column("surface_spec", sa.String(length=120), nullable=False),
        sa.Column("turf_dimensions", sa.String(length=80), nullable=False),
        sa.Column(
            "facility_notes",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("slot_duration_minutes = 60", name=op.f("ck_app_settings_slot_duration_fixed_60")),
        sa.CheckConstraint(
            "temp_lock_minutes >= 2 AND temp_lock_minutes <= 30",
            name=op.f("ck_app_settings_temp_lock_range"),
        ),
        sa.CheckConstraint(
            "cancellation_cutoff_hours >= 1 AND cancellation_cutoff_hours <= 48",
            name=op.f("ck_app_settings_cutoff_range"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_app_settings")),
    )

    op.create_table(
        "bookings",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("booking_code", sa.String(length=32), nullable=False),
        sa.Column("customer_id", sa.Uuid(), nullable=False),
        sa.Column("customer_name_snapshot", sa.String(length=120), nullable=True),
        sa.Column("mobile_snapshot", sa.String(length=15), nullable=False),
        sa.Column("booking_date", sa.Date(), nullable=False),
        sa.Column("start_hour", sa.SmallInteger(), nullable=False),
        sa.Column("end_hour", sa.SmallInteger(), nullable=False),
        sa.Column("slot_count", sa.SmallInteger(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("source", sa.String(length=20), nullable=False),
        sa.Column("payment_status", sa.String(length=24), nullable=False),
        sa.Column("payment_provider", sa.String(length=32), nullable=True),
        sa.Column("provider_order_id", sa.String(length=128), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancellation_reason", sa.String(length=255), nullable=True),
        sa.Column("created_by_admin_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["created_by_admin_id"], ["admin_users.id"], name=op.f("fk_bookings_created_by_admin_id_admin_users"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"], name=op.f("fk_bookings_customer_id_customers"), ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_bookings")),
    )
    op.create_index(op.f("ix_bookings_booking_code"), "bookings", ["booking_code"], unique=True)
    op.create_index(op.f("ix_bookings_booking_date"), "bookings", ["booking_date"], unique=False)
    op.create_index(op.f("ix_bookings_customer_id"), "bookings", ["customer_id"], unique=False)
    op.create_index(op.f("ix_bookings_mobile_snapshot"), "bookings", ["mobile_snapshot"], unique=False)
    op.create_index(op.f("ix_bookings_source"), "bookings", ["source"], unique=False)
    op.create_index(op.f("ix_bookings_status"), "bookings", ["status"], unique=False)

    op.create_table(
        "booking_slots",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("booking_id", sa.Uuid(), nullable=False),
        sa.Column("slot_date", sa.Date(), nullable=False),
        sa.Column("hour_of_day", sa.SmallInteger(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("hour_of_day >= 0 AND hour_of_day <= 23", name=op.f("ck_booking_slots_valid_hour")),
        sa.ForeignKeyConstraint(["booking_id"], ["bookings.id"], name=op.f("fk_booking_slots_booking_id_bookings"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_booking_slots")),
    )
    op.create_index(op.f("ix_booking_slots_booking_id"), "booking_slots", ["booking_id"], unique=False)
    op.create_index(op.f("ix_booking_slots_slot_date"), "booking_slots", ["slot_date"], unique=False)
    op.create_index(
        "uq_active_booking_slot",
        "booking_slots",
        ["slot_date", "hour_of_day"],
        unique=True,
        postgresql_where=sa.text("is_active = true"),
    )

    op.create_table(
        "slot_locks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("lock_group_id", sa.Uuid(), nullable=False),
        sa.Column("lock_token", sa.String(length=64), nullable=False),
        sa.Column("slot_date", sa.Date(), nullable=False),
        sa.Column("hour_of_day", sa.SmallInteger(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("hour_of_day >= 0 AND hour_of_day <= 23", name=op.f("ck_slot_locks_valid_lock_hour")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_slot_locks")),
    )
    op.create_index(op.f("ix_slot_locks_expires_at"), "slot_locks", ["expires_at"], unique=False)
    op.create_index(op.f("ix_slot_locks_lock_group_id"), "slot_locks", ["lock_group_id"], unique=False)
    op.create_index(op.f("ix_slot_locks_lock_token"), "slot_locks", ["lock_token"], unique=False)
    op.create_index(op.f("ix_slot_locks_slot_date"), "slot_locks", ["slot_date"], unique=False)
    op.create_index(
        "uq_active_slot_lock",
        "slot_locks",
        ["slot_date", "hour_of_day"],
        unique=True,
        postgresql_where=sa.text("released_at IS NULL"),
    )

    op.create_table(
        "blocked_slots",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("slot_date", sa.Date(), nullable=False),
        sa.Column("hour_of_day", sa.SmallInteger(), nullable=False),
        sa.Column("reason", sa.String(length=255), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("blocked_by_admin_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("hour_of_day >= 0 AND hour_of_day <= 23", name=op.f("ck_blocked_slots_valid_block_hour")),
        sa.ForeignKeyConstraint(["blocked_by_admin_id"], ["admin_users.id"], name=op.f("fk_blocked_slots_blocked_by_admin_id_admin_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_blocked_slots")),
    )
    op.create_index(op.f("ix_blocked_slots_slot_date"), "blocked_slots", ["slot_date"], unique=False)
    op.create_index(
        "uq_active_blocked_slot",
        "blocked_slots",
        ["slot_date", "hour_of_day"],
        unique=True,
        postgresql_where=sa.text("is_active = true"),
    )

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("actor_type", sa.String(length=20), nullable=False),
        sa.Column("actor_id", sa.String(length=64), nullable=True),
        sa.Column("action", sa.String(length=64), nullable=False),
        sa.Column("entity_type", sa.String(length=64), nullable=False),
        sa.Column("entity_id", sa.String(length=64), nullable=False),
        sa.Column(
            "metadata_json",
            sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_audit_logs")),
    )
    op.create_index(op.f("ix_audit_logs_action"), "audit_logs", ["action"], unique=False)
    op.create_index(op.f("ix_audit_logs_created_at"), "audit_logs", ["created_at"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_audit_logs_created_at"), table_name="audit_logs")
    op.drop_index(op.f("ix_audit_logs_action"), table_name="audit_logs")
    op.drop_table("audit_logs")
    op.drop_index("uq_active_blocked_slot", table_name="blocked_slots")
    op.drop_index(op.f("ix_blocked_slots_slot_date"), table_name="blocked_slots")
    op.drop_table("blocked_slots")
    op.drop_index("uq_active_slot_lock", table_name="slot_locks")
    op.drop_index(op.f("ix_slot_locks_slot_date"), table_name="slot_locks")
    op.drop_index(op.f("ix_slot_locks_lock_token"), table_name="slot_locks")
    op.drop_index(op.f("ix_slot_locks_lock_group_id"), table_name="slot_locks")
    op.drop_index(op.f("ix_slot_locks_expires_at"), table_name="slot_locks")
    op.drop_table("slot_locks")
    op.drop_index("uq_active_booking_slot", table_name="booking_slots")
    op.drop_index(op.f("ix_booking_slots_slot_date"), table_name="booking_slots")
    op.drop_index(op.f("ix_booking_slots_booking_id"), table_name="booking_slots")
    op.drop_table("booking_slots")
    op.drop_index(op.f("ix_bookings_status"), table_name="bookings")
    op.drop_index(op.f("ix_bookings_source"), table_name="bookings")
    op.drop_index(op.f("ix_bookings_mobile_snapshot"), table_name="bookings")
    op.drop_index(op.f("ix_bookings_customer_id"), table_name="bookings")
    op.drop_index(op.f("ix_bookings_booking_date"), table_name="bookings")
    op.drop_index(op.f("ix_bookings_booking_code"), table_name="bookings")
    op.drop_table("bookings")
    op.drop_table("app_settings")
    op.drop_index("uq_customers_external_auth", table_name="customers")
    op.drop_index(op.f("ix_customers_mobile_number"), table_name="customers")
    op.drop_table("customers")
    op.drop_index(op.f("ix_admin_users_email"), table_name="admin_users")
    op.drop_index(op.f("ix_admin_users_username"), table_name="admin_users")
    op.drop_table("admin_users")
