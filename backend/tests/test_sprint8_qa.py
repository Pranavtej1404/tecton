from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, settings
from app.models import AuditLog, Base, Booking, BookingSlot
from app.services.admin_service import block_admin_slots
from app.services.availability_service import create_slot_lock
from app.services.booking_service import create_booking_from_lock
from app.schemas.public import CreateBookingRequest
from app.utils.time import today_local


def _future_date(days: int = 6):
    return today_local() + timedelta(days=days)


def _login_admin(client) -> None:
    resp = client.post(
        f"{settings.API_V1_PREFIX}/admin/auth/login",
        json={"identifier": "testadmin", "password": "StrongTestPass123!"},
    )
    assert resp.status_code == 200


def test_security_headers_and_admin_no_store(api_client) -> None:
    pub = api_client.get(f"{settings.API_V1_PREFIX}/public/turf")
    assert pub.status_code == 200
    assert pub.headers.get("x-content-type-options") == "nosniff"
    assert pub.headers.get("x-frame-options") == "DENY"
    assert pub.headers.get("referrer-policy") == "strict-origin-when-cross-origin"

    _login_admin(api_client)
    adm = api_client.get(f"{settings.API_V1_PREFIX}/admin/settings")
    assert adm.status_code == 200
    assert "no-store" in (adm.headers.get("cache-control") or "")


def test_production_config_rejects_unsafe_defaults() -> None:
    unsafe_secret = Settings(
        _env_file=None,
        APP_ENV="production",
        DEBUG=False,
    )
    with pytest.raises(ValueError, match="ADMIN_JWT_SECRET"):
        unsafe_secret.validate_production_safety()

    unsafe_debug = Settings(
        APP_ENV="production",
        DEBUG=True,
        ADMIN_JWT_SECRET="x" * 40,
        DATABASE_URL="postgresql+psycopg://user:realpass@db:5432/tecton_turf",
    )
    with pytest.raises(ValueError, match="DEBUG"):
        unsafe_debug.validate_production_safety()

    safe_prod = Settings(
        APP_ENV="production",
        DEBUG=False,
        ADMIN_JWT_SECRET="x" * 40,
        DATABASE_URL="postgresql+psycopg://user:realpass@db:5432/tecton_turf",
    )
    safe_prod.validate_production_safety()


def test_rate_limiting_protects_public_lookup_and_admin_login(api_client, monkeypatch) -> None:
    monkeypatch.setattr(settings, "PUBLIC_LOOKUP_RATE_LIMIT", 3)
    for _ in range(3):
        resp = api_client.post(
            f"{settings.API_V1_PREFIX}/public/bookings/lookup",
            json={"booking_code": "TT-20261210-NONE", "mobile_number": "9820144821"},
        )
        assert resp.status_code == 404

    throttled = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings/lookup",
        json={"booking_code": "TT-20261210-NONE", "mobile_number": "9820144821"},
    )
    assert throttled.status_code == 429
    assert throttled.json()["code"] == "RATE_LIMITED"

    monkeypatch.setattr(settings, "ADMIN_LOGIN_RATE_LIMIT", 2)
    for _ in range(2):
        bad = api_client.post(
            f"{settings.API_V1_PREFIX}/admin/auth/login",
            json={"identifier": "testadmin", "password": "wrong"},
        )
        assert bad.status_code == 401

    login_throttled = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/auth/login",
        json={"identifier": "testadmin", "password": "wrong"},
    )
    assert login_throttled.status_code == 429


def test_full_end_to_end_customer_and_admin_lifecycle(
    api_client,
    isolated_db_session: sessionmaker[Session],
) -> None:
    target = _future_date(6)

    # 1. Admin logs in and updates settings -> public /turf reflects update
    _login_admin(api_client)
    upd = api_client.put(
        f"{settings.API_V1_PREFIX}/admin/settings",
        json={
            "turf_name": "Tecton Turf",
            "venue_address": "Plot 12, Turf Road",
            "contact_number": "9820199999",
            "opening_time": "07:00",
            "closing_time": "22:00",
            "operating_days": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
            "temp_lock_minutes": 10,
            "cancellation_cutoff_hours": 2,
        },
    )
    assert upd.status_code == 200
    assert upd.json()["slot_duration_minutes"] == 60

    turf = api_client.get(f"{settings.API_V1_PREFIX}/public/turf").json()
    assert turf["venue_address"] == "Plot 12, Turf Road"
    assert turf["opening_time"] == "07:00"

    # Outside updated operating hours (06:00) rejected
    outside = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [6]},
    )
    assert outside.status_code == 422

    # 2. Customer checks availability, locks 18:00-20:00, and books
    lock = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [18, 19]},
    ).json()

    booked = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock["lock_group_id"],
            "lock_token": lock["lock_token"],
            "customer_name": "E2E Player",
            "mobile_number": "9820144821",
        },
    )
    assert booked.status_code == 201
    code = booked.json()["booking_code"]

    # Confirmation endpoint masks phone and omits admin internals
    conf = api_client.get(f"{settings.API_V1_PREFIX}/public/bookings/{code}").json()
    assert conf["masked_mobile"] == "+91 ••••••4821"
    assert "mobile_number" not in conf

    # 3. Customer cancels -> slots reopen -> another customer rebooks 18:00
    cancel = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings/{code}/cancel",
        json={"mobile_number": "9820144821"},
    )
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "cancelled"

    lock2 = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [18]},
    )
    assert lock2.status_code == 201

    rebook = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock2.json()["lock_group_id"],
            "lock_token": lock2.json()["lock_token"],
            "mobile_number": "9820144899",
        },
    )
    assert rebook.status_code == 201
    code2 = rebook.json()["booking_code"]

    # 4. Admin lists, marks completed, and verifies audit log + CSV
    listing = api_client.get(
        f"{settings.API_V1_PREFIX}/admin/bookings",
        params={"search": code2},
    ).json()
    assert len(listing) == 1
    assert listing[0]["mobile_number"] == "9820144899"

    completed = api_client.patch(
        f"{settings.API_V1_PREFIX}/admin/bookings/{code2}/status",
        json={"status": "completed"},
    )
    assert completed.status_code == 200
    assert completed.json()["status"] == "completed"

    with isolated_db_session() as db:
        logs = db.scalars(select(AuditLog.action)).all()
        assert "settings_update" in logs
        assert "customer_booking_cancel" in logs
        assert "booking_status_update" in logs


def test_failed_transaction_rollback_leaves_no_orphan_slots(
    isolated_db_session: sessionmaker[Session],
    monkeypatch,
) -> None:
    target = _future_date(7)
    with isolated_db_session() as db:
        lock = create_slot_lock(db, target, [15, 16])

    def boom(*_args, **_kwargs):
        raise RuntimeError("Simulated DB flush failure")

    monkeypatch.setattr("app.services.booking_service.generate_booking_code", boom)

    with isolated_db_session() as db:
        with pytest.raises(RuntimeError):
            create_booking_from_lock(
                db,
                CreateBookingRequest(
                    lock_group_id=lock.lock_group_id,
                    lock_token=lock.lock_token,
                    mobile_number="9820144821",
                ),
            )
        db.rollback()

        assert db.scalars(select(Booking)).all() == []
        assert db.scalars(select(BookingSlot)).all() == []


def test_concurrent_booking_vs_admin_block_race(
    isolated_db_session: sessionmaker[Session],
) -> None:
    target = _future_date(8)
    with isolated_db_session() as db:
        admin_id = db.scalar(select(Booking.id))  # None
        from app.models import AdminUser

        admin = db.scalar(select(AdminUser))
        assert admin is not None
        admin_uuid = admin.id
        lock = create_slot_lock(db, target, [17])

    def customer_confirm() -> str:
        with isolated_db_session() as db:
            try:
                res = create_booking_from_lock(
                    db,
                    CreateBookingRequest(
                        lock_group_id=lock.lock_group_id,
                        lock_token=lock.lock_token,
                        mobile_number="9820144821",
                    ),
                )
                return f"BOOKED:{res.booking_code}"
            except Exception as exc:
                return f"BLOCKED_OR_CONFLICT:{exc.__class__.__name__}"

    def admin_block() -> str:
        with isolated_db_session() as db:
            try:
                block_admin_slots(db, target, [17], "Maintenance", admin_id=admin_uuid)
                return "ADMIN_BLOCKED"
            except Exception as exc:
                return f"CONFLICT:{exc.__class__.__name__}"

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(customer_confirm)
        f2 = pool.submit(admin_block)
        r1, r2 = f1.result(), f2.result()

    # Customer holds active lock, so customer succeeds and admin gets 409 Conflict (never both)
    assert ("BOOKED:" in r1 and "CONFLICT:" in r2) or ("BOOKED:" in r2 and "CONFLICT:" in r1)


def test_required_database_indexes_defined() -> None:
    booking_indexes = {idx.name for idx in Base.metadata.tables["bookings"].indexes}
    slot_indexes = {idx.name for idx in Base.metadata.tables["booking_slots"].indexes}
    lock_indexes = {idx.name for idx in Base.metadata.tables["slot_locks"].indexes}
    block_indexes = {idx.name for idx in Base.metadata.tables["blocked_slots"].indexes}

    assert "uq_active_booking_slot" in slot_indexes
    assert "uq_active_slot_lock" in lock_indexes
    assert "uq_active_blocked_slot" in block_indexes
    assert any("booking_code" in name for name in booking_indexes)
    assert any("booking_date" in name for name in booking_indexes)


def test_cors_normalizes_trailing_slash_and_supports_bearer_admin_auth(
    isolated_db_session,
    monkeypatch,
) -> None:
    from fastapi.testclient import TestClient
    from app.core.database import get_db
    from app.main import create_app

    parsed = Settings(
        _env_file=None,
        BACKEND_CORS_ORIGINS="https://turf.thetectongroup.com/, http://localhost:5173/",
    )
    assert parsed.BACKEND_CORS_ORIGINS == [
        "https://turf.thetectongroup.com",
        "http://localhost:5173",
    ]
    assert parsed.effective_cookie_samesite == "lax"

    prod_settings = Settings(
        _env_file=None,
        APP_ENV="production",
        DEBUG=False,
        ADMIN_JWT_SECRET="x" * 40,
        DATABASE_URL="postgresql+psycopg://user:realpass@db:5432/tecton_turf",
    )
    assert prod_settings.effective_cookie_samesite == "none"

    monkeypatch.setattr(
        settings,
        "BACKEND_CORS_ORIGINS",
        ["https://turf.thetectongroup.com"],
    )
    app = create_app()

    def override_get_db():
        db = isolated_db_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as client:
            preflight = client.options(
                f"{settings.API_V1_PREFIX}/public/turf",
                headers={
                    "Origin": "https://turf.thetectongroup.com",
                    "Access-Control-Request-Method": "GET",
                },
            )
            assert preflight.status_code == 200
            assert (
                preflight.headers.get("access-control-allow-origin")
                == "https://turf.thetectongroup.com"
            )

            login_resp = client.post(
                f"{settings.API_V1_PREFIX}/admin/auth/login",
                json={"identifier": "testadmin", "password": "StrongTestPass123!"},
            )
            assert login_resp.status_code == 200
            token = login_resp.json()["access_token"]
            assert token

            # Clear cookies to simulate cross-origin browser blocking third-party cookies
            client.cookies.clear()
            me_resp = client.get(
                f"{settings.API_V1_PREFIX}/admin/auth/me",
                headers={"Authorization": f"Bearer {token}"},
            )
            assert me_resp.status_code == 200
            assert me_resp.json()["username"] == "testadmin"
    finally:
        app.dependency_overrides.clear()


def test_no_show_release_slots_and_calendar_future_range(api_client) -> None:
    _login_admin(api_client)
    target = _future_date(5)

    # 1. Create booking and mark it no_show
    manual = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/bookings/manual",
        json={
            "customer_name": "No-Show Player",
            "mobile_number": "9820155511",
            "date": target.isoformat(),
            "hours": [18],
        },
    )
    assert manual.status_code == 201
    code = manual.json()["booking_code"]
    assert manual.json()["slots_active"] is True

    no_show_resp = api_client.patch(
        f"{settings.API_V1_PREFIX}/admin/bookings/{code}/status",
        json={"status": "no_show"},
    )
    assert no_show_resp.status_code == 200
    assert no_show_resp.json()["status"] == "no_show"
    assert no_show_resp.json()["slots_active"] is True

    # Release the no-show slot so another player can book it
    release_resp = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/bookings/{code}/release-slots",
        json={"reason": "Freed after 15m grace"},
    )
    assert release_resp.status_code == 200
    assert release_resp.json()["status"] == "no_show"
    assert release_resp.json()["slots_active"] is False

    cal_resp = api_client.get(
        f"{settings.API_V1_PREFIX}/admin/calendar",
        params={"date": target.isoformat()},
    )
    assert cal_resp.status_code == 200
    cal_slot_18 = next(s for s in cal_resp.json()["slots"] if s["hour"] == 18)
    assert cal_slot_18["state"] == "cancelled_open"

    # Public availability is open and another guest can book hour 18
    avail = api_client.get(
        f"{settings.API_V1_PREFIX}/public/slots/availability",
        params={"date": target.isoformat()},
    )
    assert avail.status_code == 200
    pub_slot_18 = next(s for s in avail.json()["slots"] if s["hour"] == 18)
    assert pub_slot_18["state"] == "available"
    assert pub_slot_18["is_selectable"] is True

    lock = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [18]},
    )
    assert lock.status_code == 201
    rebooked = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock.json()["lock_group_id"],
            "lock_token": lock.json()["lock_token"],
            "mobile_number": "9820155522",
        },
    )
    assert rebooked.status_code == 201

    # 2. Multi-day future range block fails atomically if any day has a confirmed booking
    range_start = target
    range_end = target + timedelta(days=2)
    conflict_range = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/calendar/block",
        json={
            "date": range_start.isoformat(),
            "end_date": range_end.isoformat(),
            "hours": [18],
            "reason": "Maintenance",
        },
    )
    assert conflict_range.status_code == 409

    # Block hour 14 across 3 future days, then unblock
    ok_range = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/calendar/block",
        json={
            "date": range_start.isoformat(),
            "end_date": range_end.isoformat(),
            "hours": [14],
            "reason": "Surface brushing",
        },
    )
    assert ok_range.status_code == 200
    assert ok_range.json()["end_date"] == range_end.isoformat()

    day3_cal = api_client.get(
        f"{settings.API_V1_PREFIX}/admin/calendar",
        params={"date": range_end.isoformat()},
    )
    assert next(s for s in day3_cal.json()["slots"] if s["hour"] == 14)["state"] == "blocked"

    unblock_range = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/calendar/unblock",
        json={
            "date": range_start.isoformat(),
            "end_date": range_end.isoformat(),
            "hours": [14],
        },
    )
    assert unblock_range.status_code == 200
    day3_after = api_client.get(
        f"{settings.API_V1_PREFIX}/admin/calendar",
        params={"date": range_end.isoformat()},
    )
    assert next(s for s in day3_after.json()["slots"] if s["hour"] == 14)["state"] == "available"


def test_upi_advance_payment_flow_and_admin_verification(api_client, monkeypatch) -> None:
    monkeypatch.setattr(settings, "UPI_ID", "tectonturf@okaxis")
    monkeypatch.setattr(settings, "UPI_PAYEE_NAME", "Tecton Turf")
    _login_admin(api_client)
    target = _future_date(6)

    # 1. Admin configures ₹1,000/hr and 20% advance
    upd = api_client.put(
        f"{settings.API_V1_PREFIX}/admin/settings",
        json={
            "turf_name": "Tecton Turf",
            "venue_address": "Yelahanka, Bengaluru",
            "contact_number": "9820199999",
            "opening_time": "06:00",
            "closing_time": "23:00",
            "operating_days": ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
            "temp_lock_minutes": 10,
            "cancellation_cutoff_hours": 2,
            "hourly_rate_inr": 1000,
            "advance_percent": 20,
        },
    )
    assert upd.status_code == 200
    assert upd.json()["hourly_rate_inr"] == 1000
    assert upd.json()["advance_percent"] == 20
    assert upd.json()["upi_id_configured"] is True

    turf = api_client.get(f"{settings.API_V1_PREFIX}/public/turf").json()
    assert turf["upi_payment_enabled"] is True
    assert turf["hourly_rate_inr"] == 1000

    # 2. Locking requires customer name + mobile when UPI_ID is configured
    missing_contact = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={"date": target.isoformat(), "hours": [18, 19]},
    )
    assert missing_contact.status_code == 422
    assert missing_contact.json()["code"] == "CUSTOMER_NAME_REQUIRED"

    # Customer locks 2 hours with name & mobile -> 20% of 2000 = 400
    lock = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={
            "date": target.isoformat(),
            "hours": [18, 19],
            "customer_name": "UPI Player",
            "mobile_number": "9820144821",
        },
    )
    assert lock.status_code == 201
    lock_data = lock.json()
    assert lock_data["customer_name"] == "UPI Player"
    assert lock_data["mobile_number"] == "9820144821"
    assert lock_data["total_amount_inr"] == 2000
    assert lock_data["advance_amount_inr"] == 400
    assert lock_data["payment_ref"].startswith("TTPAY-")
    assert "pa=tectonturf%40okaxis" in lock_data["upi_uri"]
    assert "am=400.00" in lock_data["upi_uri"]
    assert lock_data["payment_ref"] in lock_data["upi_uri"]

    # 3. Missing UTR is rejected when UPI_ID is configured
    missing_utr = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock_data["lock_group_id"],
            "lock_token": lock_data["lock_token"],
            "mobile_number": "9820144821",
        },
    )
    assert missing_utr.status_code == 422
    assert missing_utr.json()["code"] == "UTR_REQUIRED"

    # 4. Valid UTR creates booking with pending_verification
    booked = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock_data["lock_group_id"],
            "lock_token": lock_data["lock_token"],
            "customer_name": "UPI Player",
            "mobile_number": "9820144821",
            "utr_number": "435128901234",
        },
    )
    assert booked.status_code == 201
    b = booked.json()
    assert b["total_amount_inr"] == 2000
    assert b["advance_amount_inr"] == 400
    assert b["balance_amount_inr"] == 1600
    assert b["payment_status"] == "pending_verification"
    assert b["payment_ref"] == lock_data["payment_ref"]
    assert b["utr_number"] == "435128901234"

    # 5. Reusing same UTR for another booking fails with 409 DUPLICATE_UTR
    lock2 = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={
            "date": target.isoformat(),
            "hours": [20],
            "customer_name": "Second Player",
            "mobile_number": "9820144899",
        },
    ).json()
    dup_utr = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock2["lock_group_id"],
            "lock_token": lock2["lock_token"],
            "mobile_number": "9820144899",
            "utr_number": "435128901234",
        },
    )
    assert dup_utr.status_code == 409
    assert dup_utr.json()["code"] == "DUPLICATE_UTR"

    # 6. Admin can search by Payment Ref or UTR and verify payment
    by_ref = api_client.get(
        f"{settings.API_V1_PREFIX}/admin/bookings",
        params={"search": lock_data["payment_ref"]},
    ).json()
    assert len(by_ref) == 1
    assert by_ref[0]["utr_number"] == "435128901234"

    verified = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/bookings/{b['booking_code']}/verify-payment",
        json={"decision": "verify"},
    )
    assert verified.status_code == 200
    assert verified.json()["payment_status"] == "verified"

    # 7. Rejecting payment cancels booking & frees slot
    booked2 = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock2["lock_group_id"],
            "lock_token": lock2["lock_token"],
            "mobile_number": "9820144899",
            "utr_number": "998877665544",
        },
    ).json()
    rejected = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/bookings/{booked2['booking_code']}/verify-payment",
        json={"decision": "reject", "note": "UTR mismatch"},
    )
    assert rejected.status_code == 200
    assert rejected.json()["payment_status"] == "rejected"
    assert rejected.json()["status"] == "cancelled"

    avail_after = api_client.get(
        f"{settings.API_V1_PREFIX}/public/slots/availability",
        params={"date": target.isoformat()},
    ).json()
    assert next(s for s in avail_after["slots"] if s["hour"] == 20)["is_selectable"] is True


def test_admin_dashboard_lists_and_releases_active_temp_locks(
    api_client,
    isolated_db_session,
    monkeypatch,
) -> None:
    monkeypatch.setattr(settings, "UPI_ID", "tectonturf@okaxis")
    _login_admin(api_client)
    target = _future_date(4)

    lock = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={
            "date": target.isoformat(),
            "hours": [18, 19],
            "customer_name": "UPI Lock Player",
            "mobile_number": "9820144821",
        },
    )
    assert lock.status_code == 201
    lock_data = lock.json()

    # Dashboard surfaces active temp lock count + contact & payment details
    dash = api_client.get(f"{settings.API_V1_PREFIX}/admin/dashboard").json()
    assert dash["temp_locked_slots_count"] == 2
    assert len(dash["active_locks"]) == 1
    assert dash["active_locks"][0]["lock_group_id"] == lock_data["lock_group_id"]
    assert dash["active_locks"][0]["payment_ref"] == lock_data["payment_ref"]
    assert dash["active_locks"][0]["customer_name"] == "UPI Lock Player"
    assert dash["active_locks"][0]["mobile_number"] == "9820144821"
    assert dash["active_locks"][0]["advance_amount_inr"] == lock_data["advance_amount_inr"]

    # Bookings locks endpoint & calendar also show the lock details
    locks_list = api_client.get(f"{settings.API_V1_PREFIX}/admin/bookings/locks").json()
    assert len(locks_list) == 1
    assert locks_list[0]["payment_ref"] == lock_data["payment_ref"]
    assert locks_list[0]["mobile_number"] == "9820144821"

    cal = api_client.get(
        f"{settings.API_V1_PREFIX}/admin/calendar",
        params={"date": target.isoformat()},
    ).json()
    locked_slot = next(s for s in cal["slots"] if s["hour"] == 18)
    assert locked_slot["state"] == "locked"
    assert locked_slot["lock_group_id"] == lock_data["lock_group_id"]
    assert lock_data["payment_ref"] in locked_slot["note"]
    assert "UPI Lock Player" in locked_slot["note"]

    # Admin releases temp lock early -> moves into unconfirmed lock history
    rel = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/bookings/locks/{lock_data['lock_group_id']}/release"
    )
    assert rel.status_code == 200
    assert rel.json()["released_hours"] == [18, 19]

    dash_after = api_client.get(f"{settings.API_V1_PREFIX}/admin/dashboard").json()
    assert dash_after["temp_locked_slots_count"] == 0
    assert dash_after["active_locks"] == []

    # Simulate another hold timing out after 10 minutes without booking confirmation
    lock_timeout = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={
            "date": target.isoformat(),
            "hours": [20],
            "customer_name": "Paid No Confirm",
            "mobile_number": "9820199911",
        },
    ).json()
    from app.models.slot_lock import SlotLock
    from app.utils.time import now_utc

    with isolated_db_session() as db:
        rows = db.scalars(
            select(SlotLock).where(SlotLock.payment_ref == lock_timeout["payment_ref"])
        ).all()
        past_exp = now_utc() - timedelta(minutes=2)
        for row in rows:
            row.expires_at = past_exp
        db.commit()

    history = api_client.get(f"{settings.API_V1_PREFIX}/admin/bookings/locks/history").json()
    assert len(history) == 2
    by_ref = api_client.get(
        f"{settings.API_V1_PREFIX}/admin/bookings/locks/history",
        params={"search": lock_timeout["payment_ref"]},
    ).json()
    assert len(by_ref) == 1
    assert by_ref[0]["customer_name"] == "Paid No Confirm"
    assert by_ref[0]["mobile_number"] == "9820199911"
    assert by_ref[0]["status"] == "expired"

    avail_after = api_client.get(
        f"{settings.API_V1_PREFIX}/public/slots/availability",
        params={"date": target.isoformat()},
    ).json()
    assert next(s for s in avail_after["slots"] if s["hour"] == 18)["is_selectable"] is True
    assert next(s for s in avail_after["slots"] if s["hour"] == 20)["is_selectable"] is True


def test_automated_admin_emails_via_resend_for_booking_lifecycle(
    api_client,
    isolated_db_session,
    monkeypatch,
) -> None:
    import httpx
    from app.models.admin_user import AdminUser
    from app.core.security import hash_password

    sent_payloads: list[dict[str, object]] = []

    def fake_httpx_post(url: str, *, headers=None, json=None, timeout=None):
        sent_payloads.append({"url": url, "headers": headers, "json": json})
        return httpx.Response(200, json={"id": "email_123"})

    monkeypatch.setattr(settings, "UPI_ID", "vinayakrajud@okhdfcbank")
    monkeypatch.setattr(settings, "RESEND_API_KEY", "re_test_123456")
    monkeypatch.setattr(settings, "ADMIN_NOTIFICATION_EMAILS", "")
    monkeypatch.setattr(httpx, "post", fake_httpx_post)

    # Add Pranav + Vinayak as active admins alongside seeded testadmin
    with isolated_db_session() as db:
        db.add_all(
            [
                AdminUser(
                    username="pranavtej",
                    email="npranavtej@gmail.com",
                    password_hash=hash_password("Pass1234!"),
                    full_name="Pranav Tej",
                    is_active=True,
                ),
                AdminUser(
                    username="vinayak",
                    email="vinayakrajud@gmail.com",
                    password_hash=hash_password("Pass1234!"),
                    full_name="Vinayak Raju",
                    is_active=True,
                ),
            ]
        )
        db.commit()

    target = _future_date(5)

    # 1. Temp Lock -> triggers Temp Lock email with full details & all active admin recipients
    lock_resp = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={
            "date": target.isoformat(),
            "hours": [18, 19],
            "customer_name": "Arjun Nair",
            "mobile_number": "9820144821",
        },
    )
    assert lock_resp.status_code == 201
    lock_data = lock_resp.json()

    assert len(sent_payloads) == 1
    lock_email = sent_payloads[-1]["json"]
    assert lock_email["to"] == [
        "testadmin@tecton.local",
        "npranavtej@gmail.com",
        "vinayakrajud@gmail.com",
    ]
    assert "Temp Lock" in lock_email["subject"]
    assert lock_data["payment_ref"] in lock_email["text"]
    assert "Arjun Nair" in lock_email["text"]
    assert "9820144821" in lock_email["text"]

    # 2. Confirm Booking -> triggers Booking Confirmed email with UTR + payment ref + balance
    book_resp = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock_data["lock_group_id"],
            "lock_token": lock_data["lock_token"],
            "customer_name": "Arjun Nair",
            "mobile_number": "9820144821",
            "utr_number": "435128901234",
        },
    )
    assert book_resp.status_code == 201
    booking_code = book_resp.json()["booking_code"]

    assert len(sent_payloads) == 2
    booked_email = sent_payloads[-1]["json"]
    assert f"Booking Confirmed: {booking_code}" in booked_email["subject"]
    assert "435128901234" in booked_email["text"]
    assert "₹1,600" in booked_email["text"]

    # 3. Verify Payment -> triggers Payment Verified email
    _login_admin(api_client)
    verify_resp = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/bookings/{booking_code}/verify-payment",
        json={"decision": "verify", "note": "Matched on HDFC"},
    )
    assert verify_resp.status_code == 200
    assert len(sent_payloads) == 3
    assert "Payment Verified" in sent_payloads[-1]["json"]["subject"]
    assert "Matched on HDFC" in sent_payloads[-1]["json"]["text"]

    # 4. Cancel Booking -> triggers Booking Cancelled email
    cancel_resp = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/bookings/{booking_code}/cancel",
        json={"reason": "Rain cancellation", "override_cutoff": True},
    )
    assert cancel_resp.status_code == 200
    assert len(sent_payloads) == 4
    assert f"Booking Cancelled: {booking_code}" in sent_payloads[-1]["json"]["subject"]
    assert "Rain cancellation" in sent_payloads[-1]["json"]["text"]


def test_scheduled_discounts_reduce_slot_prices_and_upi_advance(api_client, monkeypatch) -> None:
    monkeypatch.setattr(settings, "UPI_ID", "vinayakrajud@okhdfcbank")
    _login_admin(api_client)
    d_start = _future_date(2)
    d_end = _future_date(4)

    # Create all-day 10% offer and midday 25% happy-hour offer (12:00-15:00)
    all_day = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/discounts",
        json={
            "name": "Weekend Flat Offer",
            "discount_percent": 10,
            "start_date": d_start.isoformat(),
            "end_date": d_end.isoformat(),
        },
    )
    assert all_day.status_code == 201
    all_day_id = all_day.json()["id"]
    assert all_day.json()["time_window_label"] == "All Day"

    happy_hr = api_client.post(
        f"{settings.API_V1_PREFIX}/admin/discounts",
        json={
            "name": "Midday Happy Hour",
            "discount_percent": 25,
            "start_date": d_start.isoformat(),
            "end_date": d_end.isoformat(),
            "start_hour": 12,
            "end_hour": 15,
        },
    )
    assert happy_hr.status_code == 201
    happy_id = happy_hr.json()["id"]
    assert happy_hr.json()["time_window_label"] == "12:00 – 15:00"

    # Dashboard & public turf expose scheduled active offers
    dash = api_client.get(f"{settings.API_V1_PREFIX}/admin/dashboard").json()
    assert len(dash["discounts"]) == 2
    turf = api_client.get(f"{settings.API_V1_PREFIX}/public/turf").json()
    assert len(turf["active_discounts"]) == 2

    # Public availability reflects per-hour best discount
    avail = api_client.get(
        f"{settings.API_V1_PREFIX}/public/slots/availability",
        params={"date": d_start.isoformat()},
    ).json()
    slot_14 = next(s for s in avail["slots"] if s["hour"] == 14)
    slot_15 = next(s for s in avail["slots"] if s["hour"] == 15)
    assert slot_14["base_price_inr"] == 1000
    assert slot_14["discount_percent"] == 25
    assert slot_14["effective_price_inr"] == 750
    assert slot_14["discount_label"] == "Midday Happy Hour"
    assert slot_15["discount_percent"] == 10
    assert slot_15["effective_price_inr"] == 900

    # Locking [14, 15] -> 750 + 900 = 1650 (saved 350 off 2000), 20% advance = 330
    lock = api_client.post(
        f"{settings.API_V1_PREFIX}/public/slots/locks",
        json={
            "date": d_start.isoformat(),
            "hours": [14, 15],
            "customer_name": "Promo Player",
            "mobile_number": "9820144821",
        },
    )
    assert lock.status_code == 201
    lock_data = lock.json()
    assert lock_data["original_amount_inr"] == 2000
    assert lock_data["discount_amount_inr"] == 350
    assert lock_data["total_amount_inr"] == 1650
    assert lock_data["advance_amount_inr"] == 330
    assert "am=330.00" in lock_data["upi_uri"]

    # Confirm booking retains discounted amounts
    booked = api_client.post(
        f"{settings.API_V1_PREFIX}/public/bookings",
        json={
            "lock_group_id": lock_data["lock_group_id"],
            "lock_token": lock_data["lock_token"],
            "customer_name": "Promo Player",
            "mobile_number": "9820144821",
            "utr_number": "554433221100",
        },
    )
    assert booked.status_code == 201
    b = booked.json()
    assert b["original_amount_inr"] == 2000
    assert b["discount_amount_inr"] == 350
    assert b["total_amount_inr"] == 1650
    assert b["advance_amount_inr"] == 330
    assert b["balance_amount_inr"] == 1320

    # Pausing & deleting discounts immediately restores full price on availability
    paused = api_client.patch(
        f"{settings.API_V1_PREFIX}/admin/discounts/{happy_id}",
        json={"is_active": False},
    )
    assert paused.status_code == 200
    assert paused.json()["is_active"] is False

    deleted = api_client.delete(f"{settings.API_V1_PREFIX}/admin/discounts/{all_day_id}")
    assert deleted.status_code == 204

    avail_after = api_client.get(
        f"{settings.API_V1_PREFIX}/public/slots/availability",
        params={"date": d_start.isoformat()},
    ).json()
    slot_14_after = next(s for s in avail_after["slots"] if s["hour"] == 14)
    assert slot_14_after["discount_percent"] == 0
    assert slot_14_after["effective_price_inr"] == 1000
