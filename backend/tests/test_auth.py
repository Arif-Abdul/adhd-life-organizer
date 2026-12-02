"""Authentication API tests."""

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from fastapi.testclient import TestClient

from backend.app.api.deps import get_db
from backend.app.db.base import Base
from backend.app.db.session import SessionLocal  # noqa: F401  (ensures engine import path)
from backend.app.main import app

engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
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


def test_register_login_me_logout_flow():
    email = "test@example.com"
    r = client.post("/api/v1/auth/register", json={"email": email, "password": "password123", "display_name": "Test"})
    assert r.status_code == 201
    body = r.json()
    assert body["email"] == email
    user_id = body["id"]

    r = client.post("/api/v1/auth/login", json={"email": email, "password": "password123"})
    assert r.status_code == 200
    token = r.json()["access_token"]
    assert token

    r = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200
    assert r.json()["id"] == user_id

    r = client.post("/api/v1/auth/logout")
    assert r.status_code == 200


def test_login_wrong_password_rejected():
    client.post("/api/v1/auth/register", json={"email": "test2@example.com", "password": "password123"})
    r = client.post("/api/v1/auth/login", json={"email": "test2@example.com", "password": "wrongpassword"})
    assert r.status_code == 401


def test_forgot_and_reset_password():
    client.post("/api/v1/auth/register", json={"email": "test3@example.com", "password": "password123"})
    r = client.post("/api/v1/auth/forgot-password", json={"email": "test3@example.com"})
    assert r.status_code == 200
    reset_token = r.json()["reset_token"]
    assert reset_token

    r = client.post("/api/v1/auth/reset-password", json={"token": reset_token, "new_password": "newpassword456"})
    assert r.status_code == 200

    r = client.post("/api/v1/auth/login", json={"email": "test3@example.com", "password": "newpassword456"})
    assert r.status_code == 200
