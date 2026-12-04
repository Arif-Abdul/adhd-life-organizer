"""Task and subtask API tests."""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from fastapi.testclient import TestClient

from backend.app.api.deps import get_db
from backend.app.db.base import Base
from backend.app.db.session import SessionLocal  # noqa: F401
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


def register_and_login(email: str, password: str = "password123") -> str:
    r = client.post("/api/v1/auth/register", json={"email": email, "password": password})
    assert r.status_code == 201
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200
    return r.json()["access_token"]


def test_task_crud_flow():
    token = register_and_login("tasks1@example.com")

    # Create task
    r = client.post(
        "/api/v1/tasks",
        json={"title": "Finish the assignment", "category": "Education", "priority": "High", "estimated_duration_minutes": 60},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 201
    task = r.json()
    task_id = task["id"]

    # Get task
    r = client.get(f"/api/v1/tasks/{task_id}", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["title"] == "Finish the assignment"

    # List tasks
    r = client.get("/api/v1/tasks", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert isinstance(r.json(), list)
    assert any(t["id"] == task_id for t in r.json())

    # Update task
    r = client.patch(
        f"/api/v1/tasks/{task_id}",
        json={"title": "Finish the assignment draft", "status": "In progress"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 200
    assert r.json()["title"] == "Finish the assignment draft"

    # Complete task
    r = client.post(f"/api/v1/tasks/{task_id}/complete", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["status"] == "Completed"

    # Un-complete task (undo a mistaken completion)
    r = client.post(f"/api/v1/tasks/{task_id}/uncomplete", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["status"] == "To do"
    assert r.json()["completed_at"] is None

    # Complete again after undoing
    r = client.post(f"/api/v1/tasks/{task_id}/complete", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["status"] == "Completed"

    # Delete task
    r = client.delete(f"/api/v1/tasks/{task_id}", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200

    r = client.get(f"/api/v1/tasks/{task_id}", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 404


def test_task_subtasks_flow():
    token = register_and_login("tasks2@example.com")
    r = client.post("/api/v1/tasks", json={"title": "Prepare portfolio website"}, headers={"Authorization": f"Bearer {token}"})
    task_id = r.json()["id"]

    r = client.post(f"/api/v1/tasks/{task_id}/subtasks", json={"title": "Choose layout", "position": 0, "estimated_duration_minutes": 30}, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 201
    subtask_id = r.json()["id"]

    r = client.get(f"/api/v1/tasks/{task_id}/subtasks", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert len(r.json()) == 1

    r = client.patch(f"/api/v1/subtasks/{subtask_id}", json={"title": "Choose layout v2", "status": "Completed"}, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["title"] == "Choose layout v2"

    r = client.delete(f"/api/v1/subtasks/{subtask_id}", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200

    r = client.get(f"/api/v1/tasks/{task_id}/subtasks", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json() == []


def test_task_isolation_between_users():
    token_a = register_and_login("iso_a@example.com")
    r = client.post("/api/v1/tasks", json={"title": "Private task A"}, headers={"Authorization": f"Bearer {token_a}"})
    task_id = r.json()["id"]

    token_b = register_and_login("iso_b@example.com")
    r = client.get(f"/api/v1/tasks/{task_id}", headers={"Authorization": f"Bearer {token_b}"})
    assert r.status_code == 404
