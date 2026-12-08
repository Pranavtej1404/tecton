from fastapi.testclient import TestClient

from app.core.config import settings
from app.core.database import get_db
from app.main import app


client = TestClient(app)


def test_health_endpoint_returns_ok() -> None:
    response = client.get(f"{settings.API_V1_PREFIX}/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == settings.APP_NAME
    assert payload["version"] == settings.APP_VERSION


def test_database_health_returns_503_when_unreachable(monkeypatch) -> None:
    def fake_verify(_db=None):
        return False, "OperationalError"

    monkeypatch.setattr("app.services.health_service.verify_database_connection", fake_verify)

    def override_get_db():
        yield None

    app.dependency_overrides[get_db] = override_get_db
    try:
        response = client.get(f"{settings.API_V1_PREFIX}/health/db")
        assert response.status_code == 503
        payload = response.json()
        assert payload["status"] == "unavailable"
        assert payload["database"] == "postgresql"
    finally:
        app.dependency_overrides.clear()


def test_database_health_returns_200_when_connected(monkeypatch) -> None:
    def fake_verify(_db=None):
        return True, None

    monkeypatch.setattr("app.services.health_service.verify_database_connection", fake_verify)

    def override_get_db():
        yield None

    app.dependency_overrides[get_db] = override_get_db
    try:
        response = client.get(f"{settings.API_V1_PREFIX}/health/db")
        assert response.status_code == 200
        payload = response.json()
        assert payload["status"] == "ok"
        assert payload["database"] == "postgresql"
    finally:
        app.dependency_overrides.clear()

