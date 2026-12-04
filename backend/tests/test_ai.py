"""AI integration tests: status, parsing, validation, and error handling."""

import asyncio
from datetime import timezone
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from fastapi.testclient import TestClient

from backend.app.api.deps import get_current_user
from backend.app.core.config import settings
from backend.app.main import app
from backend.app.services.ai.providers import (
    OpenAICompatibleProvider,
    _deadline_datetime,
    _http_error_message,
    _chat_system_prompt,
    extract_json_object,
    validate_result,
)
from backend.app.services.ai.schemas import AIParseResult, AITask
from backend.app.services.ai.service import (
    AIProviderConfig,
    _build_provider,
    _normalize_ollama_base_url,
)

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


def test_chat_system_prompt_preserves_json_example_and_includes_tasks():
    prompt = _chat_system_prompt([{"id": 7, "title": "Buy milk"}])

    assert '{"reply": string' in prompt
    assert '"id": 7' in prompt
    assert '"title": "Buy milk"' in prompt


def test_ollama_base_url_adds_v1_only_when_missing():
    assert _normalize_ollama_base_url("http://127.0.0.1:1234") == "http://127.0.0.1:1234/v1"
    assert _normalize_ollama_base_url("http://127.0.0.1:11434/v1") == "http://127.0.0.1:11434/v1"


def test_provider_rate_limit_error_explains_quota():
    assert "rate limit or quota" in _http_error_message(429)
    assert _http_error_message(503) == "The AI provider is temporarily unavailable. Please try again shortly."
    assert _http_error_message(500) == "The AI provider returned an error (status 500)."


def test_gemini_uses_google_endpoint_and_default_for_generic_model_alias():
    provider = _build_provider(
        AIProviderConfig(
            provider="gemini",
            model="gemini",
            base_url="http://127.0.0.1:1234",
            api_key="test-key",
        )
    )

    assert provider.base_url == "https://generativelanguage.googleapis.com/v1beta/openai"
    assert provider.model == "gemini-3.8-flash"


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


def test_deadline_datetime_uses_user_timezone():
    due = _deadline_datetime("tomorrow", "Asia/Kolkata")
    assert due.utcoffset().total_seconds() == 5.5 * 3600
    # 17:00 in India is 11:30 UTC.
    assert due.astimezone(timezone.utc).hour == 11
    assert due.astimezone(timezone.utc).minute == 30


def test_openai_prompt_includes_user_timezone(monkeypatch):
    provider = OpenAICompatibleProvider(
        name="fake",
        base_url="https://example.invalid/v1",
        api_key="test",
        model="fake-model",
        timeout_seconds=5,
    )
    captured: dict = {}

    async def fake_chat(messages):
        captured["messages"] = messages
        return '{"tasks": [{"title": "Buy milk"}]}'

    monkeypatch.setattr(provider, "_chat", fake_chat)
    asyncio.run(provider.parse_inbox("buy milk tomorrow", tz_name="Pacific/Auckland"))
    system = captured["messages"][0]["content"]
    assert "Pacific/Auckland" in system
    assert "Never return a bare date" in system
