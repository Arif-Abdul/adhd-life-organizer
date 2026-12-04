"""Timezone utilities shared by API routes and services.

All user-facing time logic must run in the user's own IANA timezone, not the
server's UTC clock, so the app behaves the same for clients anywhere.
"""

from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_TIMEZONE = "UTC"


def resolve_zone(name: str | None) -> ZoneInfo:
    """Return a ZoneInfo for a valid IANA name, falling back to UTC."""
    cleaned = (name or "").strip() or DEFAULT_TIMEZONE
    try:
        return ZoneInfo(cleaned)
    except (ZoneInfoNotFoundError, KeyError, ValueError):
        return ZoneInfo(DEFAULT_TIMEZONE)


def as_utc(value: datetime) -> datetime:
    """Treat naive datetimes as UTC; SQLite returns them timezone-naive."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def now_in_zone(name: str | None) -> datetime:
    """Current time in the user's timezone."""
    return datetime.now(resolve_zone(name))


def ai_time_context(name: str | None) -> str:
    """Prompt context so AI models resolve relative dates in the user's zone."""
    zone = resolve_zone(name)
    local_now = datetime.now(zone)
    zone_name = getattr(zone, "key", None) or name or DEFAULT_TIMEZONE
    raw_offset = local_now.strftime("%z")
    pretty_offset = f"UTC{raw_offset[:3]}:{raw_offset[3:]}" if raw_offset else "UTC"
    return (
        "USER LOCAL TIME CONTEXT:\n"
        f"- Your user's timezone is {zone_name} ({pretty_offset}).\n"
        f"- Their current local date and time is {local_now.isoformat(timespec='minutes')}.\n"
        "- Interpret every relative date or time in the request (today, tomorrow, next week, "
        "weekday names, 'at 9am') in this timezone.\n"
        "- When you return due_at, use ISO 8601 with an explicit UTC offset for this timezone "
        "(for example 2026-12-05T10:00:00+05:30). Never return a bare date.\n"
    )
