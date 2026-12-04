"""Notification and reminder API routes.

All endpoints are authenticated and strictly user-scoped. Reminders are gentle
and bounded: quiet hours are respected, snoozes are capped, and a user can
never see or modify another user's reminders.
"""

from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status

from backend.app.api.deps import get_current_user, get_db
from backend.app.core.timezones import resolve_zone
from backend.app.models.user_preferences import TaskReminder
from backend.app.models.user import User
from backend.app.schemas.preferences import (
    ReminderAction,
    ReminderActionResult,
    ReminderCreate,
    ReminderListResponse,
    ReminderRead,
    ReminderUpdate,
    DueRemindersResponse,
    UserPreferencesRead,
    UserPreferencesResponse,
    UserPreferencesUpdate,
)
from backend.app.services.notification_service import (
    dismiss_reminder,
    get_due_reminders,
    get_reminder_or_404,
    get_or_create_preferences,
    list_reminders,
    mark_reminder_complete,
    preferences_to_read,
    schedule_reminder,
    shift_out_of_quiet_hours,
    snooze_reminder,
    update_preferences,
)

router = APIRouter(prefix="/notifications", tags=["notifications"])


# ── Preferences ───────────────────────────────────────────────────────

@router.get("/preferences", response_model=UserPreferencesResponse)
async def get_preferences(
    user: User = Depends(get_current_user),
    db=Depends(get_db),
) -> UserPreferencesResponse:
    """Get the current user's notification preferences."""
    prefs = get_or_create_preferences(db, user.id)
    return UserPreferencesResponse(preferences=preferences_to_read(prefs))


@router.patch("/preferences", response_model=UserPreferencesResponse)
async def update_user_preferences(
    payload: UserPreferencesUpdate,
    user: User = Depends(get_current_user),
    db=Depends(get_db),
) -> UserPreferencesResponse:
    """Update the current user's notification preferences (quiet hours, etc.)."""
    prefs = update_preferences(db, user.id, payload)
    return UserPreferencesResponse(preferences=preferences_to_read(prefs))


# ── Reminders ─────────────────────────────────────────────────────────

@router.get("/reminders", response_model=ReminderListResponse)
async def list_user_reminders(
    user: User = Depends(get_current_user),
    db=Depends(get_db),
) -> ReminderListResponse:
    """List the current user's task reminders."""
    reminders = list_reminders(db, user.id)
    return ReminderListResponse(reminders=[ReminderRead.model_validate(r) for r in reminders])


@router.post("/reminders", response_model=ReminderRead, status_code=status.HTTP_201_CREATED)
async def create_reminder(
    payload: ReminderCreate,
    user: User = Depends(get_current_user),
    db=Depends(get_db),
) -> ReminderRead:
    """Schedule a gentle reminder for one of the user's tasks."""
    reminder = schedule_reminder(db, user.id, payload)
    return ReminderRead.model_validate(reminder)


@router.get("/reminders/due", response_model=DueRemindersResponse)
async def due_reminders(
    user: User = Depends(get_current_user),
    db=Depends(get_db),
) -> DueRemindersResponse:
    """Return pending reminders due now (for polling by clients/workers)."""
    now = datetime.now(timezone.utc)
    reminders = get_due_reminders(db, user.id, now=now)
    return DueRemindersResponse(due_reminders=[ReminderRead.model_validate(r) for r in reminders])


@router.patch("/reminders/{reminder_id}", response_model=ReminderRead)
async def update_reminder(
    reminder_id: int,
    payload: ReminderUpdate,
    user: User = Depends(get_current_user),
    db=Depends(get_db),
) -> ReminderRead:
    """Reschedule a reminder's fire time (quiet hours still respected)."""
    reminder = get_reminder_or_404(db, reminder_id, user.id)
    if payload.remind_at is not None:
        prefs = get_or_create_preferences(db, user.id)
        remind_at = payload.remind_at
        if remind_at.tzinfo is None:
            remind_at = remind_at.replace(tzinfo=timezone.utc)
        if prefs.quiet_hours_enabled:
            remind_at = shift_out_of_quiet_hours(
                remind_at, prefs.quiet_hours_start, prefs.quiet_hours_end, resolve_zone(getattr(user, "timezone", None))
            )
        reminder.remind_at = remind_at
    if payload.notification_type is not None:
        reminder.notification_type = payload.notification_type
    reminder.updated_at = datetime.now(timezone.utc)
    db.add(reminder)
    db.commit()
    db.refresh(reminder)
    return ReminderRead.model_validate(reminder)


@router.post("/reminders/{reminder_id}/action", response_model=ReminderActionResult)
async def reminder_action(
    reminder_id: int,
    payload: ReminderAction,
    user: User = Depends(get_current_user),
    db=Depends(get_db),
) -> ReminderActionResult:
    """Handle a notification action: start now, snooze later, busy, reschedule, complete."""
    reminder = get_reminder_or_404(db, reminder_id, user.id)
    action = payload.action

    if action == "snooze_later":
        minutes = payload.snooze_minutes or 15
        reminder = snooze_reminder(db, reminder, minutes)
        message = f"Reminder snoozed {minutes} minutes."
    elif action == "im_busy":
        reminder = dismiss_reminder(db, reminder)
        message = "Reminder dismissed. Your task is still waiting when you're ready."
    elif action == "mark_complete":
        reminder = mark_reminder_complete(db, reminder)
        message = "Task marked complete. Well done."
    elif action == "reschedule":
        if payload.new_remind_at is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="new_remind_at is required for reschedule",
            )
        prefs = get_or_create_preferences(db, user.id)
        remind_at = payload.new_remind_at
        if remind_at.tzinfo is None:
            remind_at = remind_at.replace(tzinfo=timezone.utc)
        if prefs.quiet_hours_enabled:
            remind_at = shift_out_of_quiet_hours(
                remind_at, prefs.quiet_hours_start, prefs.quiet_hours_end, resolve_zone(getattr(user, "timezone", None))
            )
        reminder.remind_at = remind_at
        reminder.status = "pending"
        reminder.updated_at = datetime.now(timezone.utc)
        db.add(reminder)
        db.commit()
        db.refresh(reminder)
        message = "Reminder rescheduled."
    elif action == "start_now":
        # No state change; the client opens the linked task.
        message = "Open your task to get started."
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unknown action")

    return ReminderActionResult(reminder=ReminderRead.model_validate(reminder), message=message)


@router.delete("/reminders/{reminder_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_reminder(
    reminder_id: int,
    user: User = Depends(get_current_user),
    db=Depends(get_db),
) -> None:
    """Delete a reminder."""
    reminder = get_reminder_or_404(db, reminder_id, user.id)
    db.delete(reminder)
    db.commit()
