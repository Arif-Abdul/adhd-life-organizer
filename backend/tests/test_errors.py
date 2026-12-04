"""Validation and error-handling tests across the API surface."""

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.api.deps import get_db
from backend.app.core.config import settings
from backend.app.db.base import Base
from backend.app.main import app

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
Base.metadata.create_all(bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db

client = TestClient(app)


def unique_email() -> str:
    return f"errors-{uuid.uuid4().hex}@example.com"


def register_and_login(email: str | None = None) -> tuple[str, str]:
    email = email or unique_email()
    r = client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPass123!"})
    assert r.status_code == 201, r.text
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPass123!"})
    assert r.status_code == 200, r.text
    return email, r.json()["access_token"]


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(autouse=True)
def mock_ai(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "mock")
    monkeypatch.setattr(settings, "environment", "development")
    client.cookies.clear()


def test_registration_rejects_short_password():
    r = client.post("/api/v1/auth/register", json={"email": unique_email(), "password": "short"})
    assert r.status_code == 422


def test_registration_rejects_invalid_email():
    r = client.post("/api/v1/auth/register", json={"email": "not-an-email", "password": "StrongPass123!"})
    assert r.status_code == 422


def test_duplicate_registration_returns_conflict():
    email, _ = register_and_login()
    r = client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPass123!"})
    assert r.status_code == 409


def test_login_rejects_wrong_password():
    email, _ = register_and_login()
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "wrong-password"})
    assert r.status_code == 401
    assert r.json()["detail"] == "Invalid email or password"


def test_protected_routes_reject_missing_and_invalid_tokens():
    assert client.get("/api/v1/tasks").status_code == 401
    assert client.get("/api/v1/tasks", headers=auth("not-a-real-token")).status_code == 401
    assert client.get("/api/v1/ai/conversations").status_code == 401


def test_task_title_validation():
    _, token = register_and_login()

    r = client.post("/api/v1/tasks", json={"title": ""}, headers=auth(token))
    assert r.status_code == 422

    r = client.post("/api/v1/tasks", json={"title": "x" * 513}, headers=auth(token))
    assert r.status_code == 422

    r = client.post("/api/v1/tasks", json={"title": "Valid title", "estimated_duration_minutes": 0}, headers=auth(token))
    assert r.status_code == 422


def test_task_enum_fields_are_validated():
    _, token = register_and_login()

    for field, value in (("category", "Chores"), ("priority", "Whenever"), ("status", "Someday")):
        r = client.post("/api/v1/tasks", json={"title": "Task", field: value}, headers=auth(token))
        assert r.status_code == 422, f"{field}={value} should be rejected"

    r = client.post("/api/v1/tasks", json={"title": "Task"}, headers=auth(token))
    assert r.status_code == 201
    created = r.json()
    assert (created["category"], created["priority"], created["status"]) == ("Other", "Normal", "To do")

    r = client.patch(f"/api/v1/tasks/{created['id']}", json={"status": "Someday"}, headers=auth(token))
    assert r.status_code == 422


def test_unknown_task_and_subtask_return_404():
    _, token = register_and_login()
    assert client.get("/api/v1/tasks/999999", headers=auth(token)).status_code == 404
    assert client.patch("/api/v1/tasks/999999", json={"title": "x"}, headers=auth(token)).status_code == 404
    assert client.patch("/api/v1/subtasks/999999", json={"status": "Completed"}, headers=auth(token)).status_code == 404


def test_ai_parse_rejects_empty_and_oversized_input():
    _, token = register_and_login()

    r = client.post("/api/v1/ai/parse-inbox", json={"text": "   "}, headers=auth(token))
    assert r.status_code == 422

    r = client.post("/api/v1/ai/parse-inbox", json={"text": "x" * 4001}, headers=auth(token))
    assert r.status_code == 422


def test_ai_chat_rejects_empty_message():
    _, token = register_and_login()
    r = client.post("/api/v1/ai/chat", json={"message": "   "}, headers=auth(token))
    assert r.status_code == 422


def test_ai_unavailable_returns_503_and_saves_nothing(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "")
    _, token = register_and_login()

    r = client.post("/api/v1/ai/chat", json={"message": "What should I do now?"}, headers=auth(token))
    assert r.status_code == 503

    assert client.get("/api/v1/ai/conversations", headers=auth(token)).json() == []
    assert client.get("/api/v1/tasks", headers=auth(token)).json() == []


def test_ai_failure_is_not_persisted_as_a_conversation(monkeypatch):
    from backend.app.services.ai.providers import ProviderResponseError
    from backend.app.services.ai.service import AIService

    _, token = register_and_login()

    async def broken_chat(self, user_message, history, tasks, config=None, tz_name=None):
        raise ProviderResponseError("The AI provider returned an invalid response. Please try again.")

    monkeypatch.setattr(AIService, "chat", broken_chat)

    r = client.post("/api/v1/ai/chat", json={"message": "add call the dentist"}, headers=auth(token))
    assert r.status_code == 502
    assert client.get("/api/v1/ai/conversations", headers=auth(token)).json() == []


def test_malformed_json_returns_422():
    _, token = register_and_login()
    r = client.post(
        "/api/v1/tasks",
        content="{not valid json",
        headers={**auth(token), "Content-Type": "application/json"},
    )
    assert r.status_code == 422
