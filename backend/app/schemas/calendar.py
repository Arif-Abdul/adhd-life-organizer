"""Pydantic schemas for Google Calendar integration."""

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


# ── OAuth flow ───────────────────────────────────────────────────────

class GoogleLoginRequest(BaseModel):
    """No body — used to trigger the login redirect."""


class CalendarCallbackState(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    state: str | None = None


# ── Connection management ────────────────────────────────────────────

class CalendarConnectionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    provider: str
    calendar_id: str
    account_email: str | None
    connection_status: str  # "connected" or "disconnected"
    created_at: datetime


class CalendarConnectionCreate(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    provider: str = "google"
    calendar_id: str = "primary"
    account_email: str | None
    connection_status: str = "connected"
    created_at: datetime


# ── Events read ───────────────────────────────────────────────────────

class CalendarEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    summary: str
    description: str | None
    start_time: datetime
    end_time: datetime
    location: str | None
    html_link: str | None


# ── Free periods & suggestions ───────────────────────────────────────

class FreePeriodRequest(BaseModel):
    date: str = Field(description="ISO-8601 date, e.g. 2026-12-15")
    duration_minutes: int = Field(default=30, ge=15, le=720)


class FreePeriodResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    start_time: datetime
    end_time: datetime


class SuggestRequest(BaseModel):
    event_title: str = Field(min_length=1, max_length=512)
    estimated_duration_minutes: int = Field(default=30, ge=15, le=480)


class SchedulingSuggestionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    event_title: str
    suggested_start_time: datetime
    suggested_end_time: datetime
