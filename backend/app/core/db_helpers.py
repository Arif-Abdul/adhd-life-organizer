"""Shared database helpers for calendar and other features."""

from sqlalchemy import select


def get_default_calendar_connection(db_session) -> object | None:
    """Get the first connected Google Calendar connection (provider='google', status='connected')."""
    conns = db_session.execute(
        select(__import__("backend.app.models.calendar_connection", fromlist=["CalendarConnection"]).CalendarConnection).where(
            __import__("backend.app.models.calendar_connection", fromlist=["CalendarConnection"]).CalendarConnection.provider == "google",  # noqa: E741
            __import__("backend.app.models.calendar_connection", fromlist=["CalendarConnection"]).CalendarConnection.connection_status == "connected",
        )
    ).scalars().all()
    return conns[0] if conns else None
