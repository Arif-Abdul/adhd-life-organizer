"""Validated schemas for AI structured output.

Model responses are untrusted input. Everything the AI returns is parsed against
these schemas before it can reach the database or the user as a suggestion.
"""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

Category = Literal["Work", "Personal", "Education", "Health", "Household", "Financial", "Other"]
Priority = Literal["Low", "Normal", "High", "Urgent"]

CATEGORY_ALIASES: dict[str, str] = {
    "work": "Work",
    "personal": "Personal",
    "education": "Education",
    "school": "Education",
    "study": "Education",
    "health": "Health",
    "health and appointments": "Health",
    "appointments": "Health",
    "medical": "Health",
    "household": "Household",
    "home": "Household",
    "chores": "Household",
    "financial": "Financial",
    "finance": "Financial",
    "money": "Financial",
    "other": "Other",
}

PRIORITY_ALIASES: dict[str, str] = {
    "low": "Low",
    "normal": "Normal",
    "medium": "Normal",
    "high": "High",
    "urgent": "Urgent",
    "critical": "Urgent",
}


def _normalize_category(value: object) -> str:
    if isinstance(value, str):
        return CATEGORY_ALIASES.get(value.strip().lower(), "Other")
    return "Other"


def _normalize_priority(value: object) -> str:
    if isinstance(value, str):
        return PRIORITY_ALIASES.get(value.strip().lower(), "Normal")
    return "Normal"


def _parse_datetime(value: object) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str):
        raw = value.strip()
        if not raw:
            return None
        # A bare date is given an evening default; never treat it as a precise time.
        if len(raw) == 10:
            raw = f"{raw}T17:00:00"
        try:
            parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            return None
    else:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


class AISubtask(BaseModel):
    title: str = Field(min_length=1, max_length=512)
    estimated_duration_minutes: int | None = Field(default=None, ge=1, le=480)

    @field_validator("title", mode="before")
    @classmethod
    def _clean_title(cls, value: object) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("subtask title must be a non-empty string")
        return value.strip()


class AITask(BaseModel):
    title: str = Field(min_length=1, max_length=512)
    description: str | None = None
    category: Category = "Other"
    priority: Priority = "Normal"
    due_at: datetime | None = None
    estimated_duration_minutes: int | None = Field(default=None, ge=1, le=1440)
    subtasks: list[AISubtask] = Field(default_factory=list)
    needs_clarification: bool = False
    clarification_question: str | None = None

    @field_validator("title", mode="before")
    @classmethod
    def _clean_title(cls, value: object) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("task title must be a non-empty string")
        return value.strip()

    @field_validator("description", mode="before")
    @classmethod
    def _clean_description(cls, value: object) -> str | None:
        if not isinstance(value, str):
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("category", mode="before")
    @classmethod
    def _clean_category(cls, value: object) -> str:
        return _normalize_category(value)

    @field_validator("priority", mode="before")
    @classmethod
    def _clean_priority(cls, value: object) -> str:
        return _normalize_priority(value)

    @field_validator("due_at", mode="before")
    @classmethod
    def _clean_due_at(cls, value: object) -> datetime | None:
        return _parse_datetime(value)

    @field_validator("subtasks")
    @classmethod
    def _limit_subtasks(cls, value: list[AISubtask]) -> list[AISubtask]:
        # Keep suggestions focused rather than overwhelming.
        return value[:8]

    @field_validator("clarification_question", mode="before")
    @classmethod
    def _clean_question(cls, value: object) -> str | None:
        if not isinstance(value, str):
            return None
        cleaned = value.strip()
        return cleaned or None

    @model_validator(mode="after")
    def _ensure_clarification_question(self) -> "AITask":
        if self.needs_clarification and not self.clarification_question:
            self.clarification_question = "Can you add a little more detail so this can be planned well?"
        return self


class AIParseResult(BaseModel):
    tasks: list[AITask] = Field(min_length=1)

    @field_validator("tasks")
    @classmethod
    def _limit_tasks(cls, value: list[AITask]) -> list[AITask]:
        return value[:10]


class AIHealthStatus(BaseModel):
    available: bool
    provider: str
    model: str
    dev_mode: bool
    message: str
