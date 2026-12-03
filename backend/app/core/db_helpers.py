"""Shared database helpers for calendar and other features."""

from sqlalchemy import select

from backend.app.models.calendar_connection import CalendarConnection


def get_default_calendar_connection(db_session, user_id: int, provider: str = "google") -> CalendarConnection | None:
    """Return the user's default connected calendar connection for the given provider."""
    return (
        db_session.execute(
            select(CalendarConnection).where(
                CalendarConnection.user_id == user_id,
                CalendarConnection.provider == provider,
                CalendarConnection.connection_status == "connected",
            )
        ).scalars().first()
    )
