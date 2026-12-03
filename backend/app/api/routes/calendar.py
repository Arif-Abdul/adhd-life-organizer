"""Google Calendar OAuth and API routes."""

from datetime import datetime, timedelta, timezone
from secrets import token_urlsafe
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user, get_db
from backend.app.core.calendar_helpers import wrap_json_payload
from backend.app.core.config import settings
from backend.app.core.db_helpers import get_default_calendar_connection
from backend.app.core.rate_limit import limiter, limiter_key
from backend.app.models.calendar_connection import CalendarConnection
from backend.app.models.user import User
from backend.app.schemas.calendar import FreePeriodRequest, SuggestRequest
from backend.app.services.calendar.service import (
    CalendarServiceError,
    find_free_periods as _find_free_periods,
    get_account_email as _get_account_email,
    get_google_oauth_url,
    handle_google_callback,
    read_events as _read_events,
    refresh_access_token as _refresh_tokens,
    revoke_tokens as _revoke_tokens,
    suggest_times as _suggest_times,
)

router = APIRouter(prefix="/calendar", tags=["calendar"])


# ── OAuth flow ───────────────────────────────────────────────────────

@router.get("/google/login")
async def google_login(request: Request, user: User = Depends(get_current_user)) -> RedirectResponse:
    """Redirect the user to Google's OAuth consent screen."""
    limiter.check(limiter_key(request))
    if not settings.google_client_id or not settings.google_client_secret:
        return RedirectResponse(url=_frontend_callback_url("error", "google_not_configured"), status_code=status.HTTP_302_FOUND)
    state = token_urlsafe(32)
    url = get_google_oauth_url(state)
    return RedirectResponse(url=url, status_code=status.HTTP_307_TEMPORARY_REDIRECT)


@router.get("/google/callback")
async def google_callback(
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RedirectResponse:
    """Exchange the Google authorization code for tokens and redirect back to the frontend."""
    limiter.check(limiter_key(request))
    _check_calendar_configured()

    state = request.query_params.get("state", "")
    code = request.query_params.get("code")

    if not code:
        return RedirectResponse(url=_frontend_callback_url("error", "missing_code"), status_code=status.HTTP_302_FOUND)

    try:
        refresh_token, account_email = handle_google_callback(state, code)
    except CalendarServiceError as exc:
        return RedirectResponse(url=_frontend_callback_url("error", str(exc)), status_code=status.HTTP_302_FOUND)

    existing = (
        db.execute(
            select(CalendarConnection).where(
                CalendarConnection.user_id == user.id,
                CalendarConnection.provider == "google",
            )
        ).scalar_one_or_none()
    )

    if existing is not None and existing.connection_status == "connected":
        _refresh_tokens(existing)
    else:
        db.add(
            CalendarConnection(
                user_id=user.id,
                provider="google",
                calendar_id="primary",
                encrypted_access_token=wrap_json_payload({
                    "access_token": refresh_token,
                    "token_expiry": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
                    "account_email": account_email,
                    "scope": settings.google_calendar_scope,
                }),
                encrypted_refresh_token=wrap_json_payload({
                    "refresh_token": refresh_token,
                    "token_expiry": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
                    "account_email": account_email,
                }),
                connection_status="connected",
            )
        )
    db.commit()

    return RedirectResponse(url=_frontend_callback_url("connected", account_email or ""), status_code=status.HTTP_302_FOUND)


# ── Connection management ────────────────────────────────────────────

@router.get("/connections")
async def list_connections(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[dict]:
    """List all calendar connections for the current user."""
    conns = (
        db.execute(
            select(CalendarConnection)
            .where(
                CalendarConnection.user_id == user.id,
                CalendarConnection.provider == "google",
            )
            .order_by(CalendarConnection.id.desc())
        )
        .scalars()
        .all()
    )

    return [
        {
            "id": c.id,
            "provider": c.provider,
            "calendar_id": c.calendar_id,
            "account_email": _get_account_email(c),
            "connection_status": c.connection_status,
            "created_at": c.created_at,
        }
        for c in conns
    ]


@router.get("/connections/{connection_id}")
async def get_connection(
    connection_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Get details for a specific calendar connection."""
    conn = _get_connection_or_404(db, connection_id, user.id)

    return {
        "id": conn.id,
        "provider": conn.provider,
        "calendar_id": conn.calendar_id,
        "account_email": _get_account_email(conn),
        "connection_status": conn.connection_status,
        "created_at": conn.created_at,
    }


@router.delete("/connections/{connection_id}")
async def delete_connection(
    connection_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Revoke tokens and remove a calendar connection."""
    conn = _get_connection_or_404(db, connection_id, user.id)

    _revoke_tokens(conn)
    db.delete(conn)
    db.commit()

    return {"detail": f"Calendar '{conn.calendar_id}' disconnected"}


@router.post("/connections/{connection_id}/revoke")
async def revoke_connection(
    connection_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Revoke tokens for a calendar connection without deleting it."""
    conn = _get_connection_or_404(db, connection_id, user.id)

    _revoke_tokens(conn)

    return {"detail": f"Tokens revoked for calendar '{conn.calendar_id}'"}


# ── Read events ───────────────────────────────────────────────────────

@router.get("/events")
async def list_events(
    start_date: Annotated[str, Query(description="Start date in YYYY-MM-DD format")],
    end_date: Annotated[str | None, Query(description="End date in YYYY-MM-DD (default: +1 day)")] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """Read upcoming events from the user's connected calendar."""
    conn = _get_default_connection(db, user.id)
    if conn is None or conn.connection_status != "connected":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active Google Calendar connection. Connect via Settings → Google Calendar.",
        )

    try:
        start = datetime.strptime(start_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        end = (datetime.strptime(end_date, "%Y-%m-%d") + timedelta(days=1)).replace(tzinfo=timezone.utc) if end_date else start + timedelta(days=1)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid date format. Use YYYY-MM-DD.")

    raw_events = _read_events(conn, start, end)

    return {
        "events": [
            {
                "id": e["id"],
                "summary": e.get("summary", ""),
                "description": e.get("description"),
                "start_time": _parse_datetime(e.get("start", {}).get("dateTime")),
                "end_time": _parse_datetime(e.get("end", {}).get("dateTime")),
                "location": e.get("location"),
                "html_link": e.get("htmlLink"),
            }
            for e in raw_events
        ],
    }


# ── Find free periods ────────────────────────────────────────────────

@router.post("/free-periods")
async def find_free_periods(payload: FreePeriodRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[dict]:
    """Find available time slots on a given day."""
    conn = _get_default_connection(db, user.id)
    if conn is None or conn.connection_status != "connected":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active Google Calendar connection.",
        )

    try:
        date_obj = datetime.strptime(payload.date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid date format: {payload.date}. Expected YYYY-MM-DD.")

    slots = _find_free_periods(conn, payload.date, payload.duration_minutes)

    return [
        {"id": s["id"], "start_time": s["start_time"], "end_time": s["end_time"]}
        for s in slots
    ]


# ── Scheduling suggestions ───────────────────────────────────────────

@router.post("/suggest")
async def suggest_times(payload: SuggestRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[dict]:
    """Get suggested time slots for a new task or event."""
    conn = _get_default_connection(db, user.id)
    if conn is None or conn.connection_status != "connected":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active Google Calendar connection.",
        )

    try:
        suggestions = _suggest_times(conn, payload.event_title, payload.estimated_duration_minutes)
    except CalendarServiceError as e:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(e))

    return [
        {
            "id": str(s["suggested_start"]),
            "event_title": payload.event_title,
            "suggested_start_time": s["suggested_start"],
            "suggested_end_time": s["suggested_end"],
        }
        for s in suggestions
    ]


# ── Internal helpers ─────────────────────────────────────────────────

def _check_calendar_configured() -> None:
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Google Calendar is not configured.")


def _frontend_callback_url(kind: str, account_email: str = "") -> str:
    params = {"calendar": kind}
    if account_email:
        params["email"] = account_email
    query = "&".join(f"{key}={quote(str(value), safe='')}" for key, value in params.items())
    return f"{settings.frontend_url}/settings?{query}"


def _get_connection_or_404(db: Session, connection_id: int, user_id: int) -> CalendarConnection:
    conn = (
        db.execute(
            select(CalendarConnection).where(
                CalendarConnection.id == connection_id,
                CalendarConnection.user_id == user_id,
                CalendarConnection.provider == "google",
            )
        ).scalar_one_or_none()
    )
    if conn is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar connection not found")
    return conn


def _get_default_connection(db: Session, user_id: int):
    return get_default_calendar_connection(db, user_id)


def _parse_datetime(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except (ValueError, TypeError):
        return None
