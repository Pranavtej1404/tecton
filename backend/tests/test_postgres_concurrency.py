"""
PostgreSQL-specific concurrency and Alembic migration verification.
Runs ONLY when POSTGRES_TEST_URL is set and reachable so we never pretend
PostgreSQL concurrency passed when PostgreSQL is offline.
"""

import os
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.schemas.public import CreateBookingRequest
from app.services.availability_service import create_slot_lock
from app.services.booking_service import create_booking_from_lock
from app.services.settings_service import get_or_create_app_settings
from app.utils.time import today_local

POSTGRES_TEST_URL = os.getenv("POSTGRES_TEST_URL")


@pytest.mark.skipif(
    not POSTGRES_TEST_URL,
    reason="POSTGRES_TEST_URL not set; PostgreSQL concurrency verification requires a running PostgreSQL instance.",
)
def test_postgresql_migrations_and_concurrent_bookings() -> None:
    assert POSTGRES_TEST_URL is not None
    cfg = Config("alembic.ini")
    cfg.set_main_option("sqlalchemy.url", POSTGRES_TEST_URL)
    command.upgrade(cfg, "head")

    engine = create_engine(POSTGRES_TEST_URL, pool_pre_ping=True, future=True)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    target = today_local() + timedelta(days=5)

    with SessionLocal() as db:
        get_or_create_app_settings(db)

    def attempt_lock_and_book(idx: int) -> str:
        with SessionLocal() as db:
            try:
                lock = create_slot_lock(db, target, [21])
                booking = create_booking_from_lock(
                    db,
                    CreateBookingRequest(
                        lock_group_id=lock.lock_group_id,
                        lock_token=lock.lock_token,
                        customer_name=f"Concurrent Player {idx}",
                        mobile_number=f"982014480{idx}",
                    ),
                )
                return f"BOOKED:{booking.booking_code}"
            except Exception as exc:
                return f"CONFLICT:{exc.__class__.__name__}"

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(attempt_lock_and_book, range(6)))

    booked = [r for r in results if r.startswith("BOOKED:")]
    assert len(booked) == 1
    assert len(results) - len(booked) == 5

    with engine.connect() as conn:
        count = conn.execute(
            text("SELECT COUNT(*) FROM booking_slots WHERE slot_date = :d AND hour_of_day = 21 AND is_active = true"),
            {"d": target},
        ).scalar_one()
        assert count == 1
    engine.dispose()
