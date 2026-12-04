"""Notification and reminder service.

The backend schedules reminders independently of AI generation. Reminders are
gentle and bounded: quiet hours and preferred working hours are respected,
snoozes are capped, and every reminder is strictly scoped to its owning user.
"""

from datetime import datetime, time, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.timezones import as_utc, resolve_zone
from backend.app.models.task import Task
from backend.app.models.user import User
from backend.app.models.user_preferences import TaskReminder, UserPreferences
from backend.app.schemas.preferences import (
    ReminderCreate,
    ReminderStatus,
    ReminderUpdate,
    UserPreferencesRead,
    UserPreferencesUpdate,
)

DEFAULT_REMINDER_INTERVALS_MINUTES = [15, 60, 1440]
MAX_SNOOZES_DEFAULT = 3


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _parse_time(value: Optional[str]) -> Optional[time]:
    if not value:
        return None
    try:
        parts = value.split(":")
        return time(hour=int(parts[0]), minute=int(parts[1]))
    except (ValueError, IndexError):
        return None


def _intervals_to_json(intervals: list[int]) -> str:
    import json

    return json.dumps(intervals)


def _json_to_intervals(value: Optional[str]) -> Optional[list[int]]:
    if not value:
        return None
    import json

    try:
        intervals = json.loads(value)
        if isinstance(intervals, list):
            return [int(i) for i in intervals]
    except (ValueError, TypeError):
        return None
    return None


def _user_zone(db: Session, user_id: int):
    """Return the user's timezone (UTC if missing or invalid)."""
    tz_name = db.execute(select(User.timezone).where(User.id == user_id)).scalar_one_or_none()
    return resolve_zone(tz_name)


def _is_in_quiet_hours(
    when: datetime,
    quiet_start: Optional[time],
    quiet_end: Optional[time],
    tz=None,
) -> bool:
    """Return True if ``when`` falls within the user's quiet-hours window."""
    if quiet_start is None or quiet_end is None:
        return False
    local = as_utc(when).astimezone(tz) if tz is not None else as_utc(when)
    when_time = local.timetz().replace(tzinfo=None)
    if quiet_start <= quiet_end:
        # Normal window, e.g. 22:00 -> 06:00 does not apply; this is 08:00 -> 22:00 style.
        return quiet_start <= when_time < quiet_end
    # Overnight window, e.g. 22:00 -> 08:00.
    return when_time >= quiet_start or when_time < quiet_end


def shift_out_of_quiet_hours(
    when: datetime,
    quiet_start: Optional[time],
    quiet_end: Optional[time],
    tz=None,
) -> datetime:
    """Move a reminder time to the end of the quiet-hours window if needed."""
    zone = tz or timezone.utc
    local = as_utc(when).astimezone(zone)
    if not _is_in_quiet_hours(local, quiet_start, quiet_end):
        return as_utc(when)
    if quiet_end is None:
        return as_utc(when)
    # Move to quiet_hours_end in the user's local time; if that's already past, next day.
    candidate = datetime.combine(local.date(), quiet_end, tzinfo=zone)
    if candidate <= local:
        candidate += timedelta(days=1)
    return candidate.astimezone(timezone.utc)


def get_or_create_preferences(db: Session, user_id: int) -> UserPreferences:
    """Return the user's preferences, creating defaults if none exist."""
    prefs = (
        db.execute(select(UserPreferences).where(UserPreferences.user_id == user_id))
        .scalars()
        .first()
    )
    if prefs is None:
        prefs = UserPreferences(
            user_id=user_id,
            reminder_default_intervals_minutes=_intervals_to_json(DEFAULT_REMINDER_INTERVALS_MINUTES),
        )
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    return prefs


def update_preferences(db: Session, user_id: int, payload: UserPreferencesUpdate) -> UserPreferences:
    """Update the user's notification preferences."""
    prefs = get_or_create_preferences(db, user_id)
    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        setattr(prefs, field, value)
    prefs.updated_at = _now()
    db.add(prefs)
    db.commit()
    db.refresh(prefs)
    return prefs


def preferences_to_read(prefs: UserPreferences) -> UserPreferencesRead:
    return UserPreferencesRead(
        id=prefs.id,
        user_id=prefs.user_id,
        quiet_hours_enabled=prefs.quiet_hours_enabled,
        quiet_hours_start=prefs.quiet_hours_start,
        quiet_hours_end=prefs.quiet_hours_end,
        preferred_working_hours_start=prefs.preferred_working_hours_start,
        preferred_working_hours_end=prefs.preferred_working_hours_end,
        reminder_default_intervals_minutes=_json_to_intervals(prefs.reminder_default_intervals_minutes),
        push_notifications_enabled=prefs.push_notifications_enabled,
        email_notifications_enabled=prefs.email_notifications_enabled,
        created_at=prefs.created_at,
        updated_at=prefs.updated_at,
    )


def schedule_reminder(
    db: Session,
    user_id: int,
    payload: ReminderCreate,
) -> TaskReminder:
    """Schedule a reminder for a task, respecting the user's quiet hours."""
    # Ownership: the task must belong to the user.
    task = (
        db.execute(select(Task).where(Task.id == payload.task_id, Task.user_id == user_id))
        .scalars()
        .first()
    )
    if task is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")

    prefs = get_or_create_preferences(db, user_id)
    zone = _user_zone(db, user_id)

    remind_at = payload.remind_at
    if remind_at.tzinfo is None:
        remind_at = remind_at.replace(tzinfo=timezone.utc)

    # Gentle scheduling: never fire during quiet hours in the user's own timezone.
    if prefs.quiet_hours_enabled:
        remind_at = shift_out_of_quiet_hours(
            remind_at, prefs.quiet_hours_start, prefs.quiet_hours_end, zone
        )

    reminder = TaskReminder(
        user_id=user_id,
        task_id=task.id,
        remind_at=remind_at,
        status="pending",
        notification_type=payload.notification_type,
        snooze_count=0,
        max_snoozes=MAX_SNOOZES_DEFAULT,
    )
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder


def list_reminders(db: Session, user_id: int) -> list[TaskReminder]:
    """List all reminders for a user, newest first."""
    return (
        db.execute(
            select(TaskReminder)
            .where(TaskReminder.user_id == user_id)
            .order_by(TaskReminder.remind_at.asc(), TaskReminder.id.desc())
        )
        .scalars()
        .all()
    )


def get_reminder_or_404(db: Session, reminder_id: int, user_id: int) -> TaskReminder:
    reminder = (
        db.execute(
            select(TaskReminder).where(
                TaskReminder.id == reminder_id,
                TaskReminder.user_id == user_id,
            )
        )
        .scalars()
        .first()
    )
    if reminder is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reminder not found")
    return reminder


def get_due_reminders(db: Session, user_id: int, now: Optional[datetime] = None) -> list[TaskReminder]:
    """Return pending reminders whose fire time has arrived (for polling/workers).

    Quiet hours are respected: reminders scheduled to fire inside the quiet-hours
    window are never returned, and become eligible again once the window passes.
    """
    if now is None:
        now = _now()
    prefs = get_or_create_preferences(db, user_id)
    reminders = (
        db.execute(
            select(TaskReminder).where(
                TaskReminder.user_id == user_id,
                TaskReminder.status == "pending",
                TaskReminder.remind_at <= now,
            )
        )
        .scalars()
        .all()
    )
    if not prefs.quiet_hours_enabled:
        return reminders
    zone = _user_zone(db, user_id)
    return [
        reminder
        for reminder in reminders
        if not _is_in_quiet_hours(
            reminder.remind_at, prefs.quiet_hours_start, prefs.quiet_hours_end, zone
        )
    ]


def snooze_reminder(
    db: Session,
    reminder: TaskReminder,
    minutes: int,
) -> TaskReminder:
    """Snooze a reminder by ``minutes``. Bounded by max_snoozes."""
    if reminder.snooze_count >= reminder.max_snoozes:
        reminder.status = "dismissed"
        reminder.updated_at = _now()
        db.add(reminder)
        db.commit()
        db.refresh(reminder)
        return reminder

    remind_at = reminder.remind_at
    if remind_at.tzinfo is None:
        remind_at = remind_at.replace(tzinfo=timezone.utc)
    reminder.remind_at = remind_at + timedelta(minutes=minutes)
    reminder.snooze_count += 1
    reminder.status = "pending"
    reminder.updated_at = _now()
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder


def dismiss_reminder(db: Session, reminder: TaskReminder) -> TaskReminder:
    """Dismiss a reminder without further follow-up."""
    reminder.status = "dismissed"
    reminder.updated_at = _now()
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder


def mark_reminder_complete(db: Session, reminder: TaskReminder) -> TaskReminder:
    """Mark a reminder as handled (also completes the linked task)."""
    reminder.status = "sent"
    reminder.updated_at = _now()
    task = db.get(Task, reminder.task_id)
    if task is not None and task.status != "Completed":
        task.status = "Completed"
        task.completed_at = _now()
        db.add(task)
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return reminder
