"""Notification and reminder tests: preferences, scheduling, snooze, isolation."""

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from backend.app.core.config import settings
from backend.app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def mock_ai(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "mock")
    monkeypatch.setattr(settings, "environment", "development")
    client.cookies.clear()
    yield


def register_and_login(
    email: str | None = None,
    password: str = "StrongPass123!",
    timezone_name: str | None = None,
) -> str:
    email = email or f"notif-{uuid.uuid4().hex}@example.com"
    payload: dict[str, str] = {"email": email, "password": password}
    if timezone_name is not None:
        payload["timezone"] = timezone_name
    r = client.post("/api/v1/auth/register", json=payload)
    assert r.status_code == 201, r.text
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def create_task(token: str, title: str = "Buy milk") -> dict:
    r = client.post(
        "/api/v1/tasks",
        json={"title": title, "category": "Household"},
        headers=auth(token),
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_preferences_defaults_are_created_on_first_read():
    token = register_and_login()
    r = client.get("/api/v1/notifications/preferences", headers=auth(token))
    assert r.status_code == 200, r.text
    body = r.json()
    prefs = body["preferences"]
    assert prefs["user_id"] is not None
    assert prefs["quiet_hours_enabled"] is False
    assert prefs["push_notifications_enabled"] is False
    assert prefs["reminder_default_intervals_minutes"] == [15, 60, 1440]


def test_preferences_update_quiet_hours():
    token = register_and_login()
    r = client.patch(
        "/api/v1/notifications/preferences",
        json={
            "quiet_hours_enabled": True,
            "quiet_hours_start": "22:00",
            "quiet_hours_end": "08:00",
            "push_notifications_enabled": True,
        },
        headers=auth(token),
    )
    assert r.status_code == 200, r.text
    body = r.json()["preferences"]
    assert body["quiet_hours_enabled"] is True
    assert body["quiet_hours_start"] == "22:00:00"
    assert body["quiet_hours_end"] == "08:00:00"
    assert body["push_notifications_enabled"] is True


def test_reminder_schedule_respects_quiet_hours():
    token = register_and_login()
    # Enable quiet hours 22:00 -> 08:00 UTC.
    client.patch(
        "/api/v1/notifications/preferences",
        json={
            "quiet_hours_enabled": True,
            "quiet_hours_start": "22:00",
            "quiet_hours_end": "08:00",
        },
        headers=auth(token),
    )

    task = create_task(token)
    # Ask for a reminder at 23:00 (inside quiet hours) -> should shift to 08:00 next day.
    remind_at = datetime(2026, 12, 5, 23, 0, 0, tzinfo=timezone.utc)
    r = client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": task["id"], "remind_at": remind_at.isoformat()},
        headers=auth(token),
    )
    assert r.status_code == 201, r.text
    body = r.json()
    expected = datetime(2026, 12, 6, 8, 0, 0, tzinfo=timezone.utc)
    assert _utc(body["remind_at"]) == expected
    assert body["status"] == "pending"


def test_reminder_quiet_hours_respect_user_timezone():
    token = register_and_login(timezone_name="Asia/Kolkata")
    # Quiet hours 22:00 -> 08:00 in the user's own timezone (IST, UTC+05:30).
    client.patch(
        "/api/v1/notifications/preferences",
        json={
            "quiet_hours_enabled": True,
            "quiet_hours_start": "22:00",
            "quiet_hours_end": "08:00",
        },
        headers=auth(token),
    )

    task = create_task(token)
    # 23:00 IST == 17:30 UTC; that is inside quiet hours locally but outside UTC quiet hours.
    remind_at = datetime(2026, 12, 5, 17, 30, 0, tzinfo=timezone.utc)
    r = client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": task["id"], "remind_at": remind_at.isoformat()},
        headers=auth(token),
    )
    assert r.status_code == 201, r.text
    body = r.json()
    # Should shift to 08:00 IST the next day == 02:30 UTC.
    expected = datetime(2026, 12, 6, 2, 30, 0, tzinfo=timezone.utc)
    assert _utc(body["remind_at"]) == expected


def test_reminder_outside_quiet_hours_keeps_time():
    token = register_and_login()
    client.patch(
        "/api/v1/notifications/preferences",
        json={"quiet_hours_enabled": True, "quiet_hours_start": "22:00", "quiet_hours_end": "08:00"},
        headers=auth(token),
    )

    task = create_task(token)
    remind_at = datetime(2026, 12, 5, 14, 0, 0, tzinfo=timezone.utc)
    r = client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": task["id"], "remind_at": remind_at.isoformat()},
        headers=auth(token),
    )
    assert r.status_code == 201, r.text
    assert _utc(r.json()["remind_at"]) == remind_at


def test_reminder_list_and_due():
    token = register_and_login()
    task = create_task(token)
    remind_at = (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat()
    client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": task["id"], "remind_at": remind_at},
        headers=auth(token),
    )

    r = client.get("/api/v1/notifications/reminders", headers=auth(token))
    assert r.status_code == 200, r.text
    assert len(r.json()["reminders"]) == 1

    # Not due yet.
    r = client.get("/api/v1/notifications/reminders/due", headers=auth(token))
    assert r.status_code == 200
    assert r.json()["due_reminders"] == []


def test_due_reminders_respect_quiet_hours():
    token = register_and_login()
    task = create_task(token)
    # Reminder scheduled to fire inside quiet hours (22:00 -> 08:00 UTC).
    remind_at = datetime(2026, 12, 4, 1, 0, 0, tzinfo=timezone.utc)
    r = client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": task["id"], "remind_at": remind_at.isoformat()},
        headers=auth(token),
    )
    reminder_id = r.json()["id"]

    # Quiet hours enabled -> the in-window due reminder must not be returned.
    client.patch(
        "/api/v1/notifications/preferences",
        json={"quiet_hours_enabled": True, "quiet_hours_start": "22:00", "quiet_hours_end": "08:00"},
        headers=auth(token),
    )
    r = client.get("/api/v1/notifications/reminders/due", headers=auth(token))
    assert r.status_code == 200
    assert r.json()["due_reminders"] == []

    # Quiet hours disabled -> the same due reminder is returned again (auto-resume).
    client.patch(
        "/api/v1/notifications/preferences",
        json={"quiet_hours_enabled": False},
        headers=auth(token),
    )
    r = client.get("/api/v1/notifications/reminders/due", headers=auth(token))
    assert r.status_code == 200
    assert len(r.json()["due_reminders"]) == 1
    assert r.json()["due_reminders"][0]["id"] == reminder_id


def test_reminder_snooze_and_dismiss():
    token = register_and_login()
    task = create_task(token)
    remind_at = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()  # already due
    r = client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": task["id"], "remind_at": remind_at},
        headers=auth(token),
    )
    reminder_id = r.json()["id"]

    # Snooze 10 minutes.
    r = client.post(
        f"/api/v1/notifications/reminders/{reminder_id}/action",
        json={"action": "snooze_later", "snooze_minutes": 10},
        headers=auth(token),
    )
    assert r.status_code == 200, r.text
    assert r.json()["reminder"]["snooze_count"] == 1
    assert r.json()["reminder"]["status"] == "pending"

    # Dismiss.
    r = client.post(
        f"/api/v1/notifications/reminders/{reminder_id}/action",
        json={"action": "im_busy"},
        headers=auth(token),
    )
    assert r.status_code == 200, r.text
    assert r.json()["reminder"]["status"] == "dismissed"


def test_reminder_mark_complete_completes_task():
    token = register_and_login()
    task = create_task(token)
    remind_at = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()
    r = client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": task["id"], "remind_at": remind_at},
        headers=auth(token),
    )
    reminder_id = r.json()["id"]

    r = client.post(
        f"/api/v1/notifications/reminders/{reminder_id}/action",
        json={"action": "mark_complete"},
        headers=auth(token),
    )
    assert r.status_code == 200, r.text
    assert r.json()["reminder"]["status"] == "sent"

    # The linked task should now be completed.
    r = client.get(f"/api/v1/tasks/{task['id']}", headers=auth(token))
    assert r.status_code == 200
    assert r.json()["status"] == "Completed"
    assert r.json()["completed_at"] is not None


def test_reminder_cross_user_isolation():
    alice = register_and_login()
    bob = register_and_login()

    alice_task = create_task(alice)
    bob_task = create_task(bob)

    # Alice creates a reminder on her own task.
    remind_at = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    r = client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": alice_task["id"], "remind_at": remind_at},
        headers=auth(alice),
    )
    assert r.status_code == 201
    reminder_id = r.json()["id"]

    # Bob cannot see Alice's reminders.
    r = client.get("/api/v1/notifications/reminders", headers=auth(bob))
    assert r.status_code == 200
    assert all(rem["task_id"] != alice_task["id"] for rem in r.json()["reminders"])

    # Bob cannot act on Alice's reminder.
    r = client.post(
        f"/api/v1/notifications/reminders/{reminder_id}/action",
        json={"action": "im_busy"},
        headers=auth(bob),
    )
    assert r.status_code == 404, r.text

    # Bob cannot create a reminder on Alice's task.
    r = client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": alice_task["id"], "remind_at": remind_at},
        headers=auth(bob),
    )
    assert r.status_code == 404, r.text


def test_reminder_requires_auth():
    r = client.get("/api/v1/notifications/reminders")
    assert r.status_code == 401, r.text
    r = client.patch("/api/v1/notifications/preferences", json={})
    assert r.status_code == 401, r.text


def _utc(iso: str) -> datetime:
    dt = datetime.fromisoformat(iso)
    if dt.tzinfo is None:
        # Server returned a naive datetime; assume UTC per the storage contract.
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def test_reschedule_reminder():
    token = register_and_login()
    task = create_task(token)
    remind_at = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    r = client.post(
        "/api/v1/notifications/reminders",
        json={"task_id": task["id"], "remind_at": remind_at},
        headers=auth(token),
    )
    reminder_id = r.json()["id"]

    new_time = (datetime.now(timezone.utc) + timedelta(hours=3)).isoformat()
    r = client.patch(
        f"/api/v1/notifications/reminders/{reminder_id}",
        json={"remind_at": new_time},
        headers=auth(token),
    )
    assert r.status_code == 200, r.text
    assert _utc(r.json()["remind_at"]) == _utc(new_time)
