"""Feedback model — tester feedback submissions (Priority 1)."""

from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.db.base import Base


class Feedback(Base):
    __tablename__ = "feedback"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    # Auto-logged context + free text.
    feature: Mapped[str | None] = mapped_column(String(length=200), nullable=True)
    page: Mapped[str | None] = mapped_column(String(length=500), nullable=True)
    feedback: Mapped[str] = mapped_column(Text, nullable=False)
    device: Mapped[str | None] = mapped_column(Text, nullable=True)
    url: Mapped[str | None] = mapped_column(String(length=1000), nullable=True)
    user_agent: Mapped[str | None] = mapped_column(Text, nullable=True)
    language: Mapped[str | None] = mapped_column(String(length=35), nullable=True)
    timezone: Mapped[str | None] = mapped_column(String(length=64), nullable=True)
    screen: Mapped[str | None] = mapped_column(String(length=32), nullable=True)
    # Original client timestamp string (falls back to created_at server-side).
    client_timestamp: Mapped[str | None] = mapped_column(String(length=64), nullable=True)
    # Optional: who submitted, if a valid token was provided. Feedback is anonymous otherwise.
    user_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
