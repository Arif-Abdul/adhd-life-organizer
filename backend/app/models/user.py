"""User model."""

from datetime import datetime, timezone

import sqlalchemy as sa
from sqlalchemy import DateTime, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.db.base import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(length=320), nullable=False, unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(length=512), nullable=False)
    display_name: Mapped[str | None] = mapped_column(String(length=120), nullable=True)
    # Admin grants *feedback viewing only* (GET /api/v1/feedback); no other privilege.
    is_admin: Mapped[bool] = mapped_column(nullable=False, default=False, server_default=sa.false())
    timezone: Mapped[str] = mapped_column(String(length=64), nullable=False, default="UTC")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    reset_tokens: Mapped[list["PasswordResetToken"]] = relationship(back_populates="user", cascade="all, delete-orphan")
