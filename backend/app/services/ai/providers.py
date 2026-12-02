"""AI provider implementations.

All providers return the same validated `AIParseResult`. The OpenAI-compatible
provider covers hosted APIs (OpenAI, Groq, Gemini's OpenAI endpoint) and local
Ollama. A deterministic mock provider exists only for development so the UI can
be exercised without sending data anywhere.
"""

from __future__ import annotations

import json
import re
from abc import ABC, abstractmethod
from datetime import datetime, timedelta, timezone

import httpx
from pydantic import ValidationError

from backend.app.services.ai.schemas import AIParseResult, AISubtask, AITask

SYSTEM_PROMPT = """You are the structuring engine for an ADHD-friendly life organizer.
Turn the user's messy capture into a small list of clear, realistic tasks.

Rules:
- Return ONLY a JSON object with this exact shape:
  {"tasks": [{"title": string, "description": string|null, "category": string,
    "priority": string, "due_at": string|null, "estimated_duration_minutes": number|null,
    "subtasks": [{"title": string, "estimated_duration_minutes": number|null}],
    "needs_clarification": boolean, "clarification_question": string|null}]}
- Separate distinct actions into separate tasks. Do not merge unrelated actions.
- Preserve the user's own details and wording where possible.
- category must be one of: Work, Personal, Education, Health, Household, Financial, Other.
- priority must be one of: Low, Normal, High, Urgent. Default to Normal.
- due_at must be null unless the user explicitly stated a date or deadline. Never invent one.
- estimated_duration_minutes must be null unless the user stated a duration or a realistic
  estimate is obvious. Never invent precision.
- Only add subtasks when the task is genuinely complex. Use 2-6 small, actionable steps.
  Leave subtasks empty for simple errands.
- needs_clarification should be true only when essential information is missing. Ask at most
  one short question in clarification_question.
- Do not include markdown, commentary, or code fences. Return valid JSON only.
"""

REPAIR_INSTRUCTION = """The previous response was not valid against the required schema.
Return the corrected JSON object only. Keep the same content, fix the structure, and do not
add commentary."""


class ProviderError(Exception):
    """Base class for AI provider failures."""


class ProviderUnavailable(ProviderError):
    """The provider is not configured or cannot be reached."""


class ProviderResponseError(ProviderError):
    """The provider replied, but with unusable output."""


def extract_json_object(content: str) -> dict:
    """Pull a JSON object out of a model reply, tolerating code fences."""
    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    start = text.find("{")
    end = text.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("response did not contain a JSON object")
    parsed = json.loads(text[start : end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("response JSON was not an object")
    return parsed


def validate_result(content: str) -> AIParseResult:
    return AIParseResult.model_validate(extract_json_object(content))


class BaseAIProvider(ABC):
    name: str = "base"
    model: str = ""

    @abstractmethod
    async def parse_inbox(self, text: str) -> AIParseResult:
        """Return validated task suggestions for raw user text."""


class OpenAICompatibleProvider(BaseAIProvider):
    def __init__(
        self,
        *,
        name: str,
        base_url: str,
        api_key: str,
        model: str,
        timeout_seconds: float,
    ) -> None:
        self.name = name
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout_seconds = timeout_seconds

    async def _chat(self, messages: list[dict[str, str]]) -> str:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
        }
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                response = await client.post(f"{self.base_url}/chat/completions", json=payload, headers=headers)
                response.raise_for_status()
        except httpx.TimeoutException as exc:
            raise ProviderUnavailable("The AI provider timed out. Please try again.") from exc
        except httpx.HTTPStatusError as exc:
            raise ProviderUnavailable(
                f"The AI provider returned an error (status {exc.response.status_code})."
            ) from exc
        except httpx.HTTPError as exc:
            raise ProviderUnavailable("Could not reach the AI provider.") from exc

        try:
            body = response.json()
            content = body["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise ProviderResponseError("The AI provider returned an unexpected response.") from exc
        if not isinstance(content, str) or not content.strip():
            raise ProviderResponseError("The AI provider returned an empty response.")
        return content

    async def parse_inbox(self, text: str) -> AIParseResult:
        messages = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": text},
        ]
        content = await self._chat(messages)
        try:
            return validate_result(content)
        except (ValueError, ValidationError):
            pass

        # One safe retry with the invalid output and the schema requirement.
        repair_messages = messages + [
            {"role": "assistant", "content": content},
            {"role": "user", "content": REPAIR_INSTRUCTION},
        ]
        repaired = await self._chat(repair_messages)
        try:
            return validate_result(repaired)
        except (ValueError, ValidationError) as exc:
            raise ProviderResponseError("The AI provider returned an invalid response. Please try again.") from exc


_WEEKDAYS = {
    "monday": 0,
    "tuesday": 1,
    "wednesday": 2,
    "thursday": 3,
    "friday": 4,
    "saturday": 5,
    "sunday": 6,
}

_CATEGORY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "Education": ("study", "assignment", "homework", "course", "exam", "python", "class", "lecture", "revise"),
    "Household": ("groceries", "clean", "laundry", "dishes", "tidy", "vacuum", "cook", "house"),
    "Health": ("doctor", "appointment", "gym", "medicine", "workout", "dentist", "therapy", "health"),
    "Financial": ("pay", "bill", "invoice", "budget", "bank", "rent", "tax", "money"),
    "Work": ("work", "meeting", "email", "project", "website", "client", "deadline", "presentation", "report"),
    "Personal": ("call", "friend", "family", "birthday", "message", "text", "visit", "mom", "dad"),
}

_DURATION_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(minutes?|mins?|hours?|hrs?)", re.IGNORECASE)
_DEADLINE_RE = re.compile(
    r"(?P<subject>[A-Za-z ]{2,60}?)\s+(?:should be finished|is due|due|needs? to be done|before|by|on)\s+"
    r"(?P<when>today|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)",
    re.IGNORECASE,
)
_LEADING_FILLER_RE = re.compile(
    r"^(?:i\s+(?:have|need|want|must|should|got)\s+to|i\s+need\s+to|i\s+want\s+to|remember\s+to|also|then|and|plus)\s+",
    re.IGNORECASE,
)
_DEADLINE_SENTENCE_RE = re.compile(
    r"^the\s+.+\s+(?:should|will|must|needs?\s+to)\s+be\b", re.IGNORECASE
)
_SUBTASK_TEMPLATES: dict[str, tuple[str, ...]] = {
    "website": ("Decide what to include", "Collect the content", "Build the first section", "Review and publish"),
    "portfolio": ("Choose the projects to show", "Collect project details", "Build the layout", "Review and publish"),
    "assignment": ("Collect the source material", "Write the first section", "Review the full draft"),
    "project": ("Clarify the outcome", "List the next few steps", "Start the first step"),
    "essay": ("Outline the argument", "Write the first draft", "Edit and proofread"),
    "report": ("Gather the data", "Draft the findings", "Review and share"),
}


def _match_category(text: str) -> str:
    lowered = text.lower()
    for category, keywords in _CATEGORY_KEYWORDS.items():
        if any(keyword in lowered for keyword in keywords):
            return category
    return "Other"


def _match_duration(text: str) -> int | None:
    match = _DURATION_RE.search(text)
    if not match:
        return None
    value = float(match.group(1))
    unit = match.group(2).lower()
    minutes = value * 60 if unit.startswith("hour") or unit.startswith("hr") else value
    return max(1, min(1440, int(minutes)))


def _match_priority(text: str) -> str:
    lowered = text.lower()
    if re.search(r"\b(urgent|asap|immediately|right away)\b", lowered):
        return "Urgent"
    if re.search(r"\b(important|deadline|exam|interview|doctor|before|by)\b", lowered):
        return "High"
    return "Normal"


def _deadline_datetime(when: str) -> datetime:
    now = datetime.now().astimezone()
    target = now.replace(hour=17, minute=0, second=0, microsecond=0)
    lowered = when.lower()
    if lowered == "today":
        if target <= now:
            target += timedelta(days=1)
    elif lowered == "tomorrow":
        target += timedelta(days=1)
    elif lowered == "next week":
        target += timedelta(days=7)
    else:
        weekday = _WEEKDAYS[lowered]
        days_ahead = (weekday - now.weekday()) % 7
        if days_ahead == 0 and target <= now:
            days_ahead = 7
        target += timedelta(days=days_ahead)
    return target


def _find_deadline(text: str) -> tuple[str | None, datetime | None]:
    match = _DEADLINE_RE.search(text)
    if not match:
        return None, None
    subject = match.group("subject").strip()
    try:
        return subject, _deadline_datetime(match.group("when"))
    except KeyError:
        return subject, None


def _split_actions(text: str) -> list[str]:
    normalized = re.sub(r"\s+", " ", text).strip()
    parts = re.split(r"(?<=[.!?;])\s+|,\s*(?:and\s+)?|\s+and\s+", normalized, flags=re.IGNORECASE)
    actions: list[str] = []
    for part in parts:
        cleaned = _LEADING_FILLER_RE.sub("", part.strip(" ,.;"))
        if len(cleaned) < 3:
            continue
        if _DEADLINE_SENTENCE_RE.match(cleaned):
            continue
        actions.append(cleaned)
    return actions


class MockAIProvider(BaseAIProvider):
    """Rule-based stand-in used only in development (`AI_PROVIDER=mock`)."""

    name = "mock"
    model = "rule-based-dev"

    async def parse_inbox(self, text: str) -> AIParseResult:
        deadline_subject, deadline = _find_deadline(text)
        tasks: list[AITask] = []

        for action in _split_actions(text):
            due = deadline
            if due and deadline_subject:
                subject_words = set(re.findall(r"[a-z]{3,}", deadline_subject.lower()))
                action_words = set(re.findall(r"[a-z]{3,}", action.lower()))
                if not (subject_words & action_words):
                    due = None
            elif due and tasks:
                # Only attach the deadline to the task that mentions its subject.
                due = None

            title = action[0].upper() + action[1:] if action else action
            subtasks: list[AISubtask] = []
            lowered = action.lower()
            for keyword, steps in _SUBTASK_TEMPLATES.items():
                if keyword in lowered:
                    subtasks = [AISubtask(title=step, estimated_duration_minutes=None) for step in steps[:4]]
                    break

            tasks.append(
                AITask(
                    title=title,
                    description=None,
                    category=_match_category(action),
                    priority=_match_priority(action),
                    due_at=due.astimezone(timezone.utc) if due else None,
                    estimated_duration_minutes=_match_duration(action),
                    subtasks=subtasks,
                    needs_clarification=False,
                    clarification_question=None,
                )
            )

        if not tasks:
            raise ProviderResponseError("Could not find any tasks in that capture.")

        return AIParseResult(tasks=tasks)
