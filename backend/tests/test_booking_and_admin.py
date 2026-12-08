from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.models import AuditLog, Booking, SlotLock
from app.utils.time import now_local, today_local


def _future_date(days_ahead: int = 3) -> date:
    return today_local() + timedelta(days=days_ahead)


def _login_admin(client) -> None:
    resp = client.post(
        f"{settings.API_V1_PREFIX}/admin/auth/login",
        json={"identifier": "testadmin", "password": "StrongTestPass123!"},
    )
    assert resp.status_code == 200
    assert settings.ADMIN_COOKIE_NAME in resp.cookies


def test_admin_auth_and_protected_endpoints(api_client) -> None:
    # Unauthenticated request must fail with 401
    unauth = api_client.get(f"{settings.API_V1_PREFIX}/admin/dashboard")
    assert unauth.status_code == 401

    # Invalid password must fail with 401
    bad = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/auth/login",
        json={"identifier": "testadmin", "password": "wrong-password"},
    )
    assert bad.status_code == 401

    # Valid login sets HTTP-only cookie and unlocks protected endpoints
    _login_admin(api_client)
    me = api_client.get(f"{settings.API_V1_PREFIX}/admin/auth/me")
    assert me.status_code == 200
    assert me.json()["username"] == "testadmin"
    assert "password_hash" not in me.json()


def test_availability_non_consecutive_and_past_slot_validation(api_client) -> None:
    target = _future_date(2)
    avail = api_client.get(
        f"{settings.API_V1_PREFIX}/public/slots/availability",
        params={"date": target.isoformat()},
    )
    assert avail.status_code == 200
    data = avail.json()
    assert data["slot_duration_minutes"] == 60
    assert len(data["slots"]) == 17  # 06:00 to 23:00

    # Non-consecutive selection rejected
    non_consec = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [17, 19]},
    )
    assert non_consec.status_code == 422

    # Past date rejected
    yesterday = today_local() - timedelta(days=1)
    past = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": yesterday.isoformat(), "hours": [18]},
    )
    assert past.status_code == 422


def test_lock_expiration_and_release(
    api_client,
    isolated_db_session: sessionmaker[Session],
) -> None:
    target = _future_date(2)

    # Create lock then release explicitly
    lock_resp = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [18, 19]},
    )
    assert lock_resp.status_code == 201
    lock_data = lock_resp.json()

    rel_resp = api_client.request(
        "DELETE",
        f"{settings.API_V1_PREFIX}/public/slots/locks/{lock_data['lock_group_id']}",
        json={"lock_token": lock_data["lock_token"]},
    )
    assert rel_resp.status_code == 204

    # Re-lock and force expiration in DB
    lock_resp2 = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [18]},
    )
    assert lock_resp2.status_code == 201
    lock2 = lock_resp2.json()

    with isolated_db_session() as db:
        row = db.scalar(select(SlotLock).where(SlotLock.lock_token == lock2["lock_token"]))
        assert row is not None
        row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()

    expired_attempt = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock2["lock_group_id"],
            "lock_token": lock2["lock_token"],
            "mobile_number": "9820144821",
        },
    )
    assert expired_attempt.status_code == 409
    assert expired_attempt.json()["code"] == "LOCK_EXPIRED"

    # Slot must be available again after expiration
    avail = api_client.get(
        f"{settings.API_V1_PREFIX}/public/slots/availability",
        params={"date": target.isoformat()},
    ).json()
    slot_18 = next(s for s in avail["slots"] if s["hour"] == 18)
    assert slot_18["state"] == "available"


def test_booking_duplicate_prevention_lookup_and_cancellation(
    api_client,
    isolated_db_session: sessionmaker[Session],
) -> None:
    target = _future_date(3)
    lock = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [18, 19]},
    ).json()

    # Confirm 2-hour consecutive booking
    created = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock["lock_group_id"],
            "lock_token": lock["lock_token"],
            "customer_name": "Rohan Test",
            "mobile_number": "9820144821",
        },
    )
    assert created.status_code == 201
    booking = created.json()
    assert booking["masked_mobile"] == "+91 ••••••4821"
    assert booking["slot_count"] == 2
    assert booking["cancellation_eligible"] is True

    # Duplicate lock/booking attempt for overlapping hour 19 must fail with 409
    dup = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [19]},
    )
    assert dup.status_code == 409

    # Lookup with wrong mobile must fail with 404
    bad_lookup = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings/lookup",
        json={"booking_code": booking["booking_code"], "mobile_number": "9999999999"},
    )
    assert bad_lookup.status_code == 404

    # Lookup with right mobile succeeds and masks mobile
    good_lookup = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings/lookup",
        json={"booking_code": booking["booking_code"], "mobile_number": "9820144821"},
    )
    assert good_lookup.status_code == 200
    assert good_lookup.json()["masked_mobile"] == "+91 ••••••4821"

    # Cancel booking -> releases slots and preserves history
    cancelled = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings/{booking['booking_code']}/cancel",
        json={"mobile_number": "9820144821", "reason": "Rain"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    avail = api_client.get(
        f"{settings.API_V1_PREFIX}/public/slots/availability",
        params={"date": target.isoformat()},
    ).json()
    slot_18 = next(s for s in avail["slots"] if s["hour"] == 18)
    assert slot_18["state"] == "available"

    with isolated_db_session() as db:
        archived = db.scalar(select(Booking).where(Booking.booking_code == booking["booking_code"]))
        assert archived is not None
        assert archived.status == "cancelled"


def test_cancellation_cutoff_enforced(api_client) -> None:
    # Find an open hour today that is within 2 hours (1 or 2 hours ahead) if possible, or adjust cutoff via admin
    target = _future_date(1)
    _login_admin(api_client)

    # Set cutoff to 48 hours so a booking 24 hours out is inside cutoff
    upd = api_client.put(
        f"{settings.API_V1_PREFIX}/admin/settings",
        json={
            "turf_name": "Tecton Turf",
            "venue_address": "Test Venue",
            "contact_number": "9820100000",
            "opening_time": "06:00",
            "closing_time": "23:00",
            "operating_days": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
            "temp_lock_minutes": 10,
            "cancellation_cutoff_hours": 48,
        },
    )
    assert upd.status_code == 200

    lock = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [10]},
    ).json()
    booking = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock["lock_group_id"],
            "lock_token": lock["lock_token"],
            "mobile_number": "9820144822",
        },
    ).json()

    assert booking["cancellation_eligible"] is False
    cancel_resp = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings/{booking['booking_code']}/cancel",
        json={"mobile_number": "9820144822"},
    )
    assert cancel_resp.status_code == 409
    assert cancel_resp.json()["code"] == "CANCELLATION_NOT_ALLOWED"


def test_admin_manual_booking_block_conflict_settings_and_dashboard(
    api_client,
    isolated_db_session: sessionmaker[Session],
) -> None:
    _login_admin(api_client)
    target = _future_date(2)

    # Create manual booking
    manual = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/bookings/manual",
        json={
            "customer_name": "Walk-in Player",
            "mobile_number": "9819233014",
            "date": target.isoformat(),
            "hours": [16, 17],
        },
    )
    assert manual.status_code == 201
    manual_data = manual.json()
    assert manual_data["source"] == "admin_manual"

    # Attempt to block booked slot 16 -> 409 Conflict (never silent overwrite)
    conflict_block = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/calendar/block",
        json={"date": target.isoformat(), "hours": [16], "reason": "Brushing"},
    )
    assert conflict_block.status_code == 409

    # Block available slot 12 and then unblock it
    ok_block = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/calendar/block",
        json={"date": target.isoformat(), "hours": [12], "reason": "Maintenance"},
    )
    assert ok_block.status_code == 200
    assert ok_block.json()["blocked_hours"] == [12]

    ok_unblock = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/calendar/unblock",
        json={"date": target.isoformat(), "hours": [12]},
    )
    assert ok_unblock.status_code == 200
    assert ok_unblock.json()["unblocked_hours"] == [12]

    # CSV export includes manual booking
    csv_resp = api_client.get(
        f"{settings.API_V1_PREFIX}/admin/bookings/export.csv",
        params={"source": "admin_manual"},
    )
    assert csv_resp.status_code == 200
    assert manual_data["booking_code"] in csv_resp.text

    # Dashboard metrics & audit logs
    dash = api_client.get(f"{settings.API_V1_PREFIX}/admin/dashboard")
    assert dash.status_code == 200
    assert dash.json()["upcoming_bookings_count"] >= 1
    assert len(dash.json()["recent_activity"]) >= 3

    with isolated_db_session() as db:
        audit_actions = db.scalars(select(AuditLog.action)).all()
        assert "manual_booking" in audit_actions
        assert "slot_block" in audit_actions
        assert "slot_unblock" in audit_actions


def test_concurrent_lock_attempts_only_one_succeeds(api_client) -> None:
    target = _future_date(4)

    def try_lock(_idx: int) -> int:
        resp = api_client.post(
            f"{settings.API_V1_PREFIX}/public/slots/locks",
            json={"date": target.isoformat(), "hours": [20]},
        )
        return resp.status_code

    with ThreadPoolExecutor(max_workers=5) as pool:
        statuses = list(pool.map(try_lock, range(5)))

    assert statuses.count(201) == 1
    assert statuses.count(409) == 4
