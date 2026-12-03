"""Pydantic schemas for user preferences and task reminders."""

from datetime import datetime, time
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


# ── Preferences ───────────────────────────────────────────────────────

class QuietHours(BaseModel):
    enabled: bool = False
    start: time | None = None
    end: time | None = None


class UserPreferencesUpdate(BaseModel):
    quiet_hours_enabled: bool | None = None
    quiet_hours_start: time | None = None
    quiet_hours_end: time | None = None
    preferred_working_hours_start: time | None = None
    preferred_working_hours_end: time | None = None
    push_notifications_enabled: bool | None = None
    email_notifications_enabled: bool | None = None


class UserPreferencesRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    quiet_hours_enabled: bool
    quiet_hours_start: time | None
    quiet_hours_end: time | None
    preferred_working_hours_start: time | None
    preferred_working_hours_end: time | None
    reminder_default_intervals_minutes: list[int] | None
    push_notifications_enabled: bool
    email_notifications_enabled: bool
    created_at: datetime
    updated_at: datetime | None


class UserPreferencesResponse(BaseModel):
    preferences: UserPreferencesRead


# ── Reminders ─────────────────────────────────────────────────────────

ReminderStatus = Literal["pending", "sent", "dismissed", "snoozed"]
NotificationType = Literal["task_due", "task_starting_soon"]


class ReminderCreate(BaseModel):
    task_id: int = Field(gt=0)
    remind_at: datetime
    notification_type: NotificationType = "task_due"


class ReminderUpdate(BaseModel):
    remind_at: datetime | None = None
    notification_type: NotificationType | None = None


class ReminderRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    task_id: int
    remind_at: datetime
    status: ReminderStatus
    notification_type: NotificationType
    snooze_count: int
    max_snoozes: int
    created_at: datetime
    updated_at: datetime | None


class ReminderListResponse(BaseModel):
    reminders: list[ReminderRead]


class ReminderAction(BaseModel):
    action: Literal["start_now", "snooze_later", "im_busy", "reschedule", "mark_complete"]
    snooze_minutes: int | None = None
    new_remind_at: datetime | None = None


class ReminderActionResult(BaseModel):
    reminder: ReminderRead
    message: str


class DueRemindersResponse(BaseModel):
    due_reminders: list[ReminderRead]
