import os
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.api.deps import rate_limiter
from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password
from app.main import app
from app.models import AdminUser, Base
from app.services.settings_service import get_or_create_app_settings


@pytest.fixture(autouse=True)
def _reset_upi_config_for_tests(monkeypatch: pytest.MonkeyPatch) -> None:
    """Default UPI_ID and RESEND_API_KEY to empty in tests unless explicitly enabled."""
    monkeypatch.setattr(settings, "UPI_ID", "")
    monkeypatch.setattr(settings, "RESEND_API_KEY", "")


@pytest.fixture()
def isolated_db_session(tmp_path: Path) -> Generator[sessionmaker[Session], None, None]:
    """
    Isolated per-test database using SQLite file (supports multi-thread connections)
    unless ISOLATED_TEST_DATABASE_URL is set to a PostgreSQL test database.
    """
    db_url = os.getenv("ISOLATED_TEST_DATABASE_URL")
    if db_url:
        engine = create_engine(db_url, pool_pre_ping=True, future=True)
    else:
        db_file = tmp_path / "tecton_test.db"
        engine = create_engine(
            f"sqlite+pysqlite:///{db_file}",
            connect_args={"check_same_thread": False},
            future=True,
        )

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
        class_=Session,
    )

    with TestingSessionLocal() as db:
        get_or_create_app_settings(db)
        db.add(
            AdminUser(
                username="testadmin",
                email="testadmin@tecton.local",
                password_hash=hash_password("StrongTestPass123!"),
                full_name="Test Secretary",
                is_active=True,
            )
        )
        db.commit()

    yield TestingSessionLocal

    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture()
def api_client(isolated_db_session: sessionmaker[Session]) -> Generator[TestClient, None, None]:
    rate_limiter.reset()

    def override_get_db() -> Generator[Session, None, None]:
        db = isolated_db_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
