"""User notification preferences model."""

from datetime import datetime, time, timezone

from sqlalchemy import Boolean, DateTime, ForeignKeyConstraint, Integer, String, Text, Time
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.db.base import Base


class UserPreferences(Base):
    """Per-user notification and scheduling preferences.

    Keeps reminder behavior gentle and user-controlled: quiet hours, working
    hours, default snooze intervals, and push/email toggles. Nothing is ever
    sent without the user opting in.
    """

    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    quiet_hours_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    quiet_hours_start: Mapped[time | None] = mapped_column(Time, nullable=True)
    quiet_hours_end: Mapped[time | None] = mapped_column(Time, nullable=True)
    preferred_working_hours_start: Mapped[time | None] = mapped_column(Time, nullable=True)
    preferred_working_hours_end: Mapped[time | None] = mapped_column(Time, nullable=True)
    reminder_default_intervals_minutes: Mapped[str | None] = mapped_column(Text, nullable=True)
    push_notifications_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    email_notifications_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
    )

    def __repr__(self) -> str:
        return f"UserPreferences(id={self.id}, user_id={self.user_id})"


class TaskReminder(Base):
    """A scheduled, user-owned reminder tied to a task.

    The backend schedules reminders independently of AI generation. A reminder
    is stored per (user, task) with a fire time, status, and snooze limit so
    follow-ups stay gentle and bounded.
    """

    __tablename__ = "task_reminders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    task_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    remind_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[str] = mapped_column(String(length=32), nullable=False, default="pending")
    notification_type: Mapped[str] = mapped_column(String(length=32), nullable=False, default="task_due")
    snooze_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_snoozes: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        ForeignKeyConstraint(["task_id"], ["tasks.id"], ondelete="CASCADE"),
    )

    def __repr__(self) -> str:
        return f"TaskReminder(id={self.id}, user_id={self.user_id}, task_id={self.task_id}, status={self.status})"
