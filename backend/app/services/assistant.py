"""Assistant context building and confirmed action application.

The AI can only propose actions. This module validates every action against the
authenticated user's records before anything is written.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import TypeAdapter
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.models.subtask import Subtask
from backend.app.models.task import Task
from backend.app.models.user import User
from backend.app.services.ai.schemas import AIChatAction

ACTION_ADAPTER = TypeAdapter(AIChatAction)

PRIORITY_RANK = {"Urgent": 0, "High": 1, "Normal": 2, "Low": 3}


def task_context(db: Session, user_id: int, limit: int = 200) -> list[dict]:
    """Serialize the user's own tasks for the assistant prompt."""
    tasks = db.execute(
        select(Task)
        .where(Task.user_id == user_id)
        .order_by(Task.created_at.desc())
        .limit(limit)
    ).scalars().all()
    context: list[dict] = []
    for task in tasks:
        subtasks = db.execute(
            select(Subtask).where(Subtask.parent_task_id == task.id, Subtask.user_id == user_id).order_by(Subtask.position)
        ).scalars().all()
        context.append(
            {
                "id": task.id,
                "title": task.title,
                "category": task.category,
                "priority": task.priority,
                "status": task.status,
                "due_at": task.due_at.isoformat() if task.due_at else None,
                "estimated_duration_minutes": task.estimated_duration_minutes,
                "subtasks": [{"title": s.title, "status": s.status} for s in subtasks],
            }
        )
    return context


def _owned_task(db: Session, task_id: int, user_id: int) -> Task | None:
    task = db.get(Task, task_id)
    if task is None or task.user_id != user_id:
        return None
    return task


def _next_subtask_position(db: Session, task_id: int) -> int:
    result = db.execute(select(Subtask).where(Subtask.parent_task_id == task_id).order_by(Subtask.position.desc())).scalars().first()
    return (result.position + 1) if result is not None else 0


def sanitize_actions(db: Session, user_id: int, actions: list[AIChatAction]) -> tuple[list[AIChatAction], int]:
    """Drop actions that reference tasks the user does not own."""
    kept: list[AIChatAction] = []
    dropped = 0
    for action in actions:
        if action.type == "create_task":
            kept.append(action)
            continue
        if _owned_task(db, action.task_id, user_id) is None:
            dropped += 1
            continue
        kept.append(action)
    return kept, dropped


def apply_actions(db: Session, user: User, actions: list[AIChatAction]) -> list[dict]:
    """Apply confirmed actions with strict ownership checks. Caller commits."""
    results: list[dict] = []
    now = datetime.now(timezone.utc)

    for action in actions:
        if action.type == "create_task":
            task = Task(
                user_id=user.id,
                title=action.title,
                description=action.description,
                category=action.category,
                priority=action.priority,
                status="To do",
                due_at=action.due_at,
                estimated_duration_minutes=action.estimated_duration_minutes,
                source_text=None,
            )
            db.add(task)
            db.flush()
            for position, subtask in enumerate(action.subtasks):
                db.add(
                    Subtask(
                        user_id=user.id,
                        parent_task_id=task.id,
                        title=subtask.title,
                        position=position,
                        estimated_duration_minutes=subtask.estimated_duration_minutes,
                    )
                )
            results.append({"type": action.type, "status": "applied", "task_id": task.id, "title": task.title})

        elif action.type == "update_task":
            task = _owned_task(db, action.task_id, user.id)
            if task is None:
                results.append({"type": action.type, "status": "skipped", "task_id": action.task_id})
                continue
            if action.title is not None:
                task.title = action.title
            if action.description is not None:
                task.description = action.description
            if action.category is not None:
                task.category = action.category
            if action.priority is not None:
                task.priority = action.priority
            if action.status is not None:
                task.status = action.status
                if action.status == "Completed" and task.completed_at is None:
                    task.completed_at = now
            if action.due_at is not None:
                task.due_at = action.due_at
            if action.estimated_duration_minutes is not None:
                task.estimated_duration_minutes = action.estimated_duration_minutes
            task.updated_at = now
            results.append({"type": action.type, "status": "applied", "task_id": task.id, "title": task.title})

        elif action.type == "complete_task":
            task = _owned_task(db, action.task_id, user.id)
            if task is None:
                results.append({"type": action.type, "status": "skipped", "task_id": action.task_id})
                continue
            task.status = "Completed"
            task.completed_at = now
            task.updated_at = now
            results.append({"type": action.type, "status": "applied", "task_id": task.id, "title": task.title})

        elif action.type == "create_subtask":
            task = _owned_task(db, action.task_id, user.id)
            if task is None:
                results.append({"type": action.type, "status": "skipped", "task_id": action.task_id})
                continue
            subtask = Subtask(
                user_id=user.id,
                parent_task_id=task.id,
                title=action.title,
                position=_next_subtask_position(db, task.id),
                estimated_duration_minutes=action.estimated_duration_minutes,
            )
            db.add(subtask)
            db.flush()
            results.append(
                {
                    "type": action.type,
                    "status": "applied",
                    "task_id": task.id,
                    "subtask_id": subtask.id,
                    "title": subtask.title,
                }
            )

    return results


def open_tasks(db: Session, user_id: int) -> list[Task]:
    return list(
        db.execute(
            select(Task).where(Task.user_id == user_id, Task.status.notin_(["Completed", "Archived"]))
        ).scalars().all()
    )


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def rank_open_tasks(tasks: list[Task]) -> list[Task]:
    return sorted(
        tasks,
        key=lambda task: (
            PRIORITY_RANK.get(task.priority, 2),
            _aware(task.due_at).timestamp() if task.due_at else float("inf"),
            task.created_at,
        ),
    )


def recommend_next(db: Session, user: User) -> tuple[Task | None, str]:
    ranked = rank_open_tasks(open_tasks(db, user.id))
    if not ranked:
        return None, "There is nothing open right now. Capture a thought when something comes up."
    task = ranked[0]
    reason_parts = [f"{task.priority} priority", task.category]
    if task.estimated_duration_minutes:
        reason_parts.append(f"about {task.estimated_duration_minutes} minutes")
    if task.due_at:
        reason_parts.append(f"due {task.due_at.date().isoformat()}")
    return task, "Suggested because it is " + ", ".join(reason_parts) + "."


def _user_zone(user: User) -> ZoneInfo:
    try:
        return ZoneInfo(user.timezone or "UTC")
    except (ZoneInfoNotFoundError, KeyError, ValueError):
        return ZoneInfo("UTC")


def daily_plan(db: Session, user: User) -> dict:
    tz = _user_zone(user)
    local_now = datetime.now(tz)
    today_end_local = local_now.replace(hour=23, minute=59, second=59, microsecond=999999)
    today_end = today_end_local.astimezone(timezone.utc)
    week_end = (today_end_local + timedelta(days=7)).astimezone(timezone.utc)
    ranked = rank_open_tasks(open_tasks(db, user.id))

    focus, reason = recommend_next(db, user)

    today_tasks = [
        task
        for task in ranked
        if (_aware(task.due_at) and _aware(task.due_at) <= today_end) or task.status == "In progress"
    ]
    upcoming = [
        task
        for task in ranked
        if _aware(task.due_at) and today_end < _aware(task.due_at) <= week_end
    ]
    upcoming.sort(key=lambda task: _aware(task.due_at) or datetime.max.replace(tzinfo=timezone.utc))

    return {
        "date": local_now.date().isoformat(),
        "focus_task": focus,
        "reason": reason,
        "today_tasks": today_tasks,
        "upcoming_deadlines": upcoming,
        "note": "One small step is enough. You can change the plan at any time.",
    }


def recovery_plan(db: Session, user: User) -> dict:
    """Build a calm, non-judgmental reorganization snapshot when tasks fall behind."""
    tz = _user_zone(user)
    local_now = datetime.now(tz)
    now_utc = local_now.astimezone(timezone.utc)
    today_end_utc = local_now.replace(hour=23, minute=59, second=59, microsecond=999999).astimezone(timezone.utc)
    ranked = rank_open_tasks(open_tasks(db, user.id))

    overdue = [
        task
        for task in ranked
        if _aware(task.due_at) is not None and _aware(task.due_at) < now_utc and task.status != "Postponed"
    ]
    fixed_commitments = [
        task
        for task in ranked
        if task.scheduled_start is not None and _aware(task.scheduled_start) <= today_end_utc
    ]
    flexible = [
        task
        for task in ranked
        if task not in overdue and task not in fixed_commitments
    ]
    next_step, reason = recommend_next(db, user)

    if overdue:
        message = (
            f"Plans shift — you have {len(overdue)} overdue item{'s' if len(overdue) != 1 else ''}. "
            "Let's pick one tiny step now and gently move or postpone the rest."
        )
    else:
        message = "You're caught up on due dates. Pick one small step whenever you're ready."

    return {
        "date": local_now.date().isoformat(),
        "message": message,
        "overdue_tasks": overdue,
        "fixed_commitments": fixed_commitments,
        "flexible_tasks": flexible[:8],
        "recommended_next": next_step,
        "reason": reason,
    }


def weekly_summary(db: Session, user: User) -> dict:
    """Return an encouraging 7-day completion summary without punitive streaks."""
    tz = _user_zone(user)
    local_now = datetime.now(tz)
    week_ago_utc = (local_now - timedelta(days=7)).astimezone(timezone.utc)

    all_tasks = db.execute(select(Task).where(Task.user_id == user.id)).scalars().all()
    completed_recent = [
        task
        for task in all_tasks
        if task.status == "Completed"
        and _aware(task.completed_at or task.updated_at or task.created_at) >= week_ago_utc
    ]
    open_list = [task for task in all_tasks if task.status not in {"Completed", "Archived"}]
    postponed_count = sum(1 for task in all_tasks if task.status == "Postponed")

    by_category: dict[str, int] = {}
    for task in completed_recent:
        by_category[task.category] = by_category.get(task.category, 0) + 1

    count = len(completed_recent)
    if count == 0:
        encouragement = "Every week looks different. One tiny completed step counts just as much as a big one."
    elif count < 5:
        encouragement = f"You finished {count} task{'s' if count != 1 else ''} this week — steady, calm progress."
    else:
        encouragement = f"You wrapped up {count} tasks over the last 7 days. Remember to pace yourself and rest too."

    return {
        "completed_last_7_days": count,
        "open_count": len(open_list),
        "postponed_count": postponed_count,
        "by_category": by_category,
        "encouragement": encouragement,
    }
