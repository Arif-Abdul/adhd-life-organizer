"""AI assistant tests: conversation flow, action confirmation, and isolation."""

import uuid

import pytest
from fastapi.testclient import TestClient

from backend.app.core.config import settings
from backend.app.main import app
from backend.app.services.ai.schemas import CompleteTaskAction
from backend.app.services.assistant import sanitize_actions

client = TestClient(app)


@pytest.fixture(autouse=True)
def mock_ai(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "mock")
    monkeypatch.setattr(settings, "environment", "development")
    client.cookies.clear()
    monkeypatch.setattr(settings, "ai_api_key", "")
    monkeypatch.setattr(settings, "ai_model", "")
    monkeypatch.setattr(settings, "ai_base_url", "")
    yield


def register_and_login() -> str:
    email = f"assistant-{uuid.uuid4().hex}@example.com"
    r = client.post("/api/v1/auth/register", json={"email": email, "password": "StrongPass123!"})
    assert r.status_code == 201, r.text
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "StrongPass123!"})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def create_task(token: str, **fields) -> dict:
    payload = {"title": "Placeholder task", **fields}
    r = client.post("/api/v1/tasks", json=payload, headers=auth(token))
    assert r.status_code == 201, r.text
    return r.json()


def test_chat_proposes_create_and_applies_after_confirmation():
    token = register_and_login()

    r = client.post("/api/v1/ai/chat", json={"message": "add buy milk"}, headers=auth(token))
    assert r.status_code == 200, r.text
    body = r.json()
    assistant = body["assistant_message"]
    assert assistant["actions_status"] == "pending"
    assert assistant["actions"]
    assert assistant["actions"][0]["type"] == "create_task"

    # Nothing is saved before confirmation.
    r = client.get("/api/v1/tasks", headers=auth(token))
    assert r.json() == []

    r = client.post(f"/api/v1/ai/messages/{assistant['id']}/apply", headers=auth(token))
    assert r.status_code == 200, r.text
    assert r.json()["results"][0]["status"] == "applied"

    r = client.get("/api/v1/tasks", headers=auth(token))
    tasks = r.json()
    assert len(tasks) == 1
    assert tasks[0]["title"].lower() == "buy milk"

    # Applying twice is refused.
    r = client.post(f"/api/v1/ai/messages/{assistant['id']}/apply", headers=auth(token))
    assert r.status_code == 409


def test_chat_dismiss_prevents_apply():
    token = register_and_login()
    r = client.post("/api/v1/ai/chat", json={"message": "add call the dentist"}, headers=auth(token))
    assistant = r.json()["assistant_message"]

    r = client.post(f"/api/v1/ai/messages/{assistant['id']}/dismiss", headers=auth(token))
    assert r.status_code == 200
    assert r.json()["actions_status"] == "dismissed"

    r = client.post(f"/api/v1/ai/messages/{assistant['id']}/apply", headers=auth(token))
    assert r.status_code == 409


def test_chat_recommends_next_action_without_writes():
    token = register_and_login()
    low = create_task(token, title="Tidy the desk", priority="Low")
    high = create_task(token, title="Submit the assignment", priority="High", category="Education")

    r = client.post("/api/v1/ai/chat", json={"message": "What should I do now?"}, headers=auth(token))
    assert r.status_code == 200
    body = r.json()
    assert body["assistant_message"]["actions"] is None
    assert body["assistant_message"]["content"]

    r = client.get("/api/v1/ai/recommend-next", headers=auth(token))
    assert r.status_code == 200
    recommended = r.json()["task"]
    assert recommended["id"] == high["id"]
    assert recommended["id"] != low["id"]


def test_complete_action_requires_confirmation_and_completes_task():
    token = register_and_login()
    task = create_task(token, title="Buy stamps")

    r = client.post("/api/v1/ai/chat", json={"message": "mark buy stamps complete"}, headers=auth(token))
    assistant = r.json()["assistant_message"]
    assert assistant["actions"][0]["type"] == "complete_task"

    # Still open until applied.
    r = client.get(f"/api/v1/tasks/{task['id']}", headers=auth(token))
    assert r.json()["status"] == "To do"

    r = client.post(f"/api/v1/ai/messages/{assistant['id']}/apply", headers=auth(token))
    assert r.status_code == 200
    r = client.get(f"/api/v1/tasks/{task['id']}", headers=auth(token))
    assert r.json()["status"] == "Completed"
    assert r.json()["completed_at"] is not None


def test_conversations_are_isolated_between_users():
    alice = register_and_login()
    bob = register_and_login()

    r = client.post("/api/v1/ai/chat", json={"message": "What should I do now?"}, headers=auth(alice))
    assert r.status_code == 200
    conversation = r.json()["conversation"]
    message = r.json()["assistant_message"]

    r = client.get(f"/api/v1/ai/conversations/{conversation['id']}", headers=auth(bob))
    assert r.status_code == 404

    r = client.post("/api/v1/ai/chat", json={"message": "Hi", "conversation_id": conversation["id"]}, headers=auth(bob))
    assert r.status_code == 404

    r = client.post(f"/api/v1/ai/messages/{message['id']}/apply", headers=auth(bob))
    assert r.status_code == 404

    r = client.get("/api/v1/ai/conversations", headers=auth(bob))
    assert r.json() == []


def test_conversation_history_is_returned():
    token = register_and_login()
    r = client.post("/api/v1/ai/chat", json={"message": "What should I do now?"}, headers=auth(token))
    conversation_id = r.json()["conversation"]["id"]

    r = client.post("/api/v1/ai/chat", json={"message": "Thanks", "conversation_id": conversation_id}, headers=auth(token))
    assert r.status_code == 200
    assert r.json()["conversation"]["id"] == conversation_id

    r = client.get(f"/api/v1/ai/conversations/{conversation_id}", headers=auth(token))
    body = r.json()
    assert len(body["messages"]) == 4
    assert body["messages"][0]["role"] == "user"


def test_chat_requires_auth():
    r = client.post("/api/v1/ai/chat", json={"message": "Hello"})
    assert r.status_code == 401


def test_chat_unavailable_when_ai_not_configured(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "")
    token = register_and_login()
    r = client.post("/api/v1/ai/chat", json={"message": "Hello"}, headers=auth(token))
    assert r.status_code == 503


def test_daily_plan_returns_focus_and_today_tasks():
    from datetime import datetime, timezone

    token = register_and_login()
    focus = create_task(
        token,
        title="Finish the report",
        priority="Urgent",
        due_at=datetime.now(timezone.utc).isoformat(),
    )
    create_task(token, title="Later task", priority="Low", due_at="2026-12-20T15:00:00+00:00")

    r = client.get("/api/v1/ai/daily-plan", headers=auth(token))
    assert r.status_code == 200
    body = r.json()
    assert body["focus_task"]["id"] == focus["id"]
    assert any(task["id"] == focus["id"] for task in body["today_tasks"])
    assert body["note"]


def test_sanitize_actions_drops_tasks_owned_by_another_user():
    register_and_login()
    bob = register_and_login()
    bob_task = create_task(bob, title="Bob private task")

    from backend.app.api.deps import get_db

    session_generator = app.dependency_overrides[get_db]()
    db = next(session_generator)
    try:
        kept, dropped = sanitize_actions(db, 999999, [CompleteTaskAction(type="complete_task", task_id=bob_task["id"])])
        assert kept == []
        assert dropped == 1
    finally:
        session_generator.close()


def test_task_breakdown_endpoint_and_ownership():
    alice = register_and_login()
    bob = register_and_login()

    task = client.post(
        "/api/v1/tasks",
        json={"title": "Prepare portfolio website", "category": "Work", "priority": "High"},
        headers=auth(alice),
    ).json()

    r = client.post("/api/v1/ai/breakdown", json={"task_id": task["id"]}, headers=auth(alice))
    assert r.status_code == 200
    subtasks = r.json()["subtasks"]
    assert len(subtasks) >= 2

    # Bob cannot break down Alice's task by id.
    forbidden = client.post("/api/v1/ai/breakdown", json={"task_id": task["id"]}, headers=auth(bob))
    assert forbidden.status_code == 404


def test_recovery_plan_and_weekly_summary():
    token = register_and_login()
    overdue_due = "2020-01-01T12:00:00Z"
    t1 = client.post(
        "/api/v1/tasks",
        json={"title": "Pay utility bill", "priority": "High", "due_at": overdue_due},
        headers=auth(token),
    ).json()
    t2 = client.post(
        "/api/v1/tasks",
        json={"title": "Write report", "priority": "Normal"},
        headers=auth(token),
    ).json()
    client.post(f"/api/v1/tasks/{t2['id']}/complete", headers=auth(token))

    recovery = client.get("/api/v1/ai/recovery-plan", headers=auth(token))
    assert recovery.status_code == 200
    body = recovery.json()
    assert len(body["overdue_tasks"]) == 1
    assert body["overdue_tasks"][0]["id"] == t1["id"]
    assert body["recommended_next"]["id"] == t1["id"]

    summary = client.get("/api/v1/ai/summary", headers=auth(token))
    assert summary.status_code == 200
    s_body = summary.json()
    assert s_body["completed_last_7_days"] == 1
    assert s_body["open_count"] == 1
    assert s_body["by_category"]["Other"] == 1
