"""AI integration tests: status, parsing, validation, and error handling."""

import asyncio
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from fastapi.testclient import TestClient

from backend.app.api.deps import get_current_user
from backend.app.core.config import settings
from backend.app.main import app
from backend.app.services.ai.providers import OpenAICompatibleProvider, extract_json_object, validate_result
from backend.app.services.ai.schemas import AIParseResult, AITask

client = TestClient(app)


@pytest.fixture(autouse=True)
def fake_user():
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=1, email="ai@example.com")
    yield
    app.dependency_overrides.pop(get_current_user, None)


@pytest.fixture(autouse=True)
def reset_ai_settings(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "")
    monkeypatch.setattr(settings, "ai_api_key", "")
    monkeypatch.setattr(settings, "ai_model", "")
    monkeypatch.setattr(settings, "ai_base_url", "")
    monkeypatch.setattr(settings, "environment", "development")
    yield


def test_status_when_unconfigured():
    r = client.get("/api/v1/ai/status")
    assert r.status_code == 200
    body = r.json()
    assert body["available"] is False
    assert body["provider"] == ""


def test_parse_inbox_with_dev_mock(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "mock")

    text = (
        "I have to finish the website, buy groceries, call my friend, and study Python. "
        "The website should be finished before Thursday."
    )
    r = client.post("/api/v1/ai/parse-inbox", json={"text": text})

    assert r.status_code == 200
    body = r.json()
    assert body["provider"] == "mock"
    assert body["dev_mode"] is True
    assert len(body["tasks"]) >= 3
    categories = {task["category"] for task in body["tasks"]}
    assert "Education" in categories
    assert "Household" in categories
    assert all(task["title"] for task in body["tasks"])
    website = next(task for task in body["tasks"] if "website" in task["title"].lower())
    assert website["due_at"] is not None
    assert website["subtasks"]


def test_parse_inbox_rejects_empty_text(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "mock")
    r = client.post("/api/v1/ai/parse-inbox", json={"text": "   "})
    assert r.status_code == 422


def test_mock_is_unavailable_outside_development(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "mock")
    monkeypatch.setattr(settings, "environment", "production")

    r = client.get("/api/v1/ai/status")
    assert r.json()["available"] is False

    r = client.post("/api/v1/ai/parse-inbox", json={"text": "Buy milk"})
    assert r.status_code == 503


def test_hosted_provider_requires_api_key(monkeypatch):
    monkeypatch.setattr(settings, "ai_provider", "openai")
    r = client.get("/api/v1/ai/status")
    body = r.json()
    assert body["available"] is False
    assert "AI_API_KEY" in body["message"]


def test_schema_normalizes_aliases_and_caps_subtasks():
    task = AITask.model_validate(
        {
            "title": "  Finish the essay  ",
            "category": "school",
            "priority": "critical",
            "due_at": "2026-12-10",
            "subtasks": [{"title": f"Step {i}"} for i in range(20)],
        }
    )
    assert task.title == "Finish the essay"
    assert task.category == "Education"
    assert task.priority == "Urgent"
    assert task.due_at is not None and task.due_at.hour == 17
    assert len(task.subtasks) == 8


def test_schema_rejects_empty_title():
    with pytest.raises(ValidationError):
        AITask.model_validate({"title": "   "})


def test_parse_result_requires_at_least_one_task():
    with pytest.raises(ValidationError):
        AIParseResult.model_validate({"tasks": []})


def test_extract_json_object_handles_code_fences():
    parsed = extract_json_object('```json\n{"tasks": [{"title": "Buy milk"}]}\n```')
    result = AIParseResult.model_validate(parsed)
    assert result.tasks[0].title == "Buy milk"


def test_extract_json_object_rejects_non_json():
    with pytest.raises(ValueError):
        extract_json_object("I could not do that")


def test_provider_retries_once_on_invalid_output(monkeypatch):
    provider = OpenAICompatibleProvider(
        name="fake",
        base_url="https://example.invalid/v1",
        api_key="test",
        model="fake-model",
        timeout_seconds=5,
    )
    replies = iter(["not json", '{"tasks": [{"title": "Buy milk"}]}'])

    async def fake_chat(messages):
        return next(replies)

    monkeypatch.setattr(provider, "_chat", fake_chat)
    result = asyncio.run(provider.parse_inbox("buy milk"))
    assert result.tasks[0].title == "Buy milk"
    assert validate_result('{"tasks": [{"title": "x"}]}').tasks[0].title == "x"
