"""Google Calendar OAuth and API routes."""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user
from backend.app.core.calendar_helpers import wrap_json_payload
from backend.app.core.config import settings
from backend.app.core.security import decode_access_token
from backend.app.db.session import SessionLocal
from backend.app.models.calendar_connection import CalendarConnection
from backend.app.schemas.calendar import (
    FreePeriodRequest,
    FreePeriodResponse,
    GoogleLoginRequest,
    SchedulingSuggestionResponse,
    SuggestRequest,
)

# Import service functions at module level for cleaner route code.
# These are intentionally not imported as `as _xxx` aliases to keep the API surface clear.
from backend.app.services.calendar.service import (  # noqa: E402
    CalendarServiceError,
    get_account_email as _get_account_email,
    find_free_periods as _find_free_periods,
    refresh_access_token as _refresh_tokens,
    read_events as _read_events,
    revoke_tokens as _revoke_tokens,
    suggest_times as _suggest_times,
)


router = APIRouter(prefix="/api/v1/calendar", tags=["calendar"])

_SESSION: Session | None = None


# ── OAuth flow ───────────────────────────────────────────────────────

@router.get("/google/login")
async def google_login() -> Response:
    """Redirect to Google OAuth consent screen."""
    _check_calendar_configured()
    state = __import__("secrets").token_urlsafe(32)
    url = _build_oauth_url(state)
    return Response(status_code=status.HTTP_307_TEMPORARY_REDIRECT, url=url)


@router.get("/google/callback")
async def google_callback(request: Request):
    """Handle the OAuth callback from Google."""
    _check_calendar_configured()

    state = request.query_params.get("state", "")
    code = request.query_params.get("code")

    if not code:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing authorization code")

    # Verify the user is authenticated (cookie token)
    bearer = None
    auth_header = request.headers.get("Authorization")
    cookie_token = request.cookies.get("access_token")
    if auth_header and auth_header.startswith("Bearer "):
        bearer = auth_header[len("Bearer "):].strip()
    elif cookie_token:
        bearer = cookie_token

    if not bearer:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    try:
        user_id_str = decode_access_token(bearer)  # type: ignore[attr-defined]
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token")
    try:
        user_id = int(user_id_str)
    except (TypeError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authentication token")

    # Exchange code for tokens
    refresh_token, account_email = _exchange_oauth_code(state, code)  # type: ignore[assignment]

    db = SessionLocal()
    try:
        existing = db.execute(
            select(CalendarConnection).where(
                CalendarConnection.user_id == user_id,
                CalendarConnection.provider == "google",
            )
        ).scalar_one_or_none()

        if existing is not None and existing.connection_status == "connected":
            _refresh_tokens(existing)  # type: ignore[arg-type]
            return Response(
                content=_json_response({"detail": "Calendar reconnected successfully", "account_email": account_email}),
                media_type="application/json",
            )

        # Create new connection
        conn = CalendarConnection(
            user_id=user_id,
            provider="google",
            calendar_id="primary",
            encrypted_access_token=wrap_json_payload({
                "access_token": refresh_token,
                "token_expiry": datetime.now(timezone.utc) + timedelta(hours=1),
                "account_email": account_email,
                "scope": settings.google_calendar_scope,
            }),
            encrypted_refresh_token=wrap_json_payload({
                "refresh_token": refresh_token,
                "token_expiry": datetime.now(timezone.utc) + timedelta(hours=1),
                "account_email": account_email,
            }),
            connection_status="connected",
        )

        db.add(conn)
        db.commit()
    finally:
        db.close()

    return Response(
        content=_json_response({"detail": "Calendar connected successfully", "account_email": account_email}),
        status_code=201,
        media_type="application/json",
    )


# ── Connection management ────────────────────────────────────────────

@router.get("/connections")
async def list_connections(user: Annotated["User", Depends(get_current_user)]):  # type: ignore[name-defined]
    """List all calendar connections for the current user."""
    db = SessionLocal()
    try:
        conns = db.execute(
            select(CalendarConnection).where(
                CalendarConnection.user_id == user.id,
                CalendarConnection.provider == "google",
            )
        ).scalars().all()

        result = [
            {
                "id": c.id,
                "provider": c.provider,
                "calendar_id": c.calendar_id,
                "account_email": _get_account_email(c),  # type: ignore[arg-type]
                "connection_status": c.connection_status,
                "created_at": c.created_at,
            }
            for c in conns
        ]

        return result
    finally:
        db.close()


@router.get("/connections/{connection_id}")
async def get_connection(
    connection_id: int,
    user: Annotated["User", Depends(get_current_user)],  # type: ignore[name-defined]
):
    """Get details for a specific calendar connection."""
    db = SessionLocal()
    try:
        conn = db.execute(
            select(CalendarConnection).where(
                CalendarConnection.id == connection_id,
                CalendarConnection.user_id == user.id,
                CalendarConnection.provider == "google",
            )
        ).scalar_one_or_none()

        if conn is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar connection not found")

        email = _get_account_email(conn)  # type: ignore[arg-type]
        return {
            "id": conn.id,
            "provider": conn.provider,
            "calendar_id": conn.calendar_id,
            "account_email": email,
            "connection_status": conn.connection_status,
            "created_at": conn.created_at,
        }
    finally:
        db.close()


@router.delete("/connections/{connection_id}")
async def delete_connection(
    connection_id: int,
    user: Annotated["User", Depends(get_current_user)],  # type: ignore[name-defined]
):
    """Revoke tokens and remove a calendar connection."""
    db = SessionLocal()
    try:
        conn = db.execute(
            select(CalendarConnection).where(
                CalendarConnection.id == connection_id,
                CalendarConnection.user_id == user.id,
                CalendarConnection.provider == "google",
            )
        ).scalar_one_or_none()

        if conn is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar connection not found")

        _revoke_tokens(conn)  # type: ignore[arg-type]
        db.delete(conn)
        db.commit()
    finally:
        db.close()

    return {"detail": f"Calendar '{conn.calendar_id}' disconnected"}  # type: ignore[name-defined]


@router.post("/connections/{connection_id}/revoke")
async def revoke_connection(
    connection_id: int,
    user: Annotated["User", Depends(get_current_user)],  # type: ignore[name-defined]
):
    """Revoke tokens for a calendar connection without deleting it."""
    db = SessionLocal()
    try:
        conn = db.execute(
            select(CalendarConnection).where(
                CalendarConnection.id == connection_id,
                CalendarConnection.user_id == user.id,
                CalendarConnection.provider == "google",
            )
        ).scalar_one_or_none()

        if conn is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Calendar connection not found")

        _revoke_tokens(conn)  # type: ignore[arg-type]
    finally:
        db.close()

    return {"detail": f"Tokens revoked for calendar '{conn.calendar_id}'"}  # type: ignore[name-defined]


# ── Read events ───────────────────────────────────────────────────────

@router.get("/events")
async def list_events(
    start_date: Annotated[str, Query(description="Start date in YYYY-MM-DD format")],
    end_date: Annotated[str | None, Query(description="End date in YYYY-MM-DD (default: +1 day)")] = None,
):
    """Read upcoming events from connected calendars."""
    conn = _get_default_connection()
    if conn is None or conn.connection_status != "connected":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active Google Calendar connection. Connect via Settings → Google Calendar.",
        )

    try:
        start = datetime.strptime(start_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        end_dt = (datetime.strptime(end_date or start_date, "%Y-%m-%d") + timedelta(days=1)).replace(tzinfo=timezone.utc) if end_date else start + timedelta(days=1)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid date format. Use YYYY-MM-DD.")

    raw_events = _read_events(conn, start, end_dt)  # type: ignore[arg-type]

    return {
        "events": [
            {
                "id": e["id"],
                "summary": e.get("summary", ""),
                "description": e.get("description"),
                "start_time": __parse_datetime(e.get("start", {}).get("dateTime")),
                "end_time": __parse_datetime(e.get("end", {}).get("dateTime")),
                "location": e.get("location"),
            }
            for e in raw_events
        ],
    }


# ── Find free periods ────────────────────────────────────────────────

@router.post("/free-periods")
async def find_free_periods(payload: FreePeriodRequest):
    """Find available time slots on a given day."""
    conn = _get_default_connection()
    if conn is None or conn.connection_status != "connected":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active Google Calendar connection.",
        )

    try:
        date_obj = datetime.strptime(payload.date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid date format: {payload.date}. Expected YYYY-MM-DD.")

    slots = _find_free_periods(conn, payload.date, payload.duration_minutes)  # type: ignore[assignment]
    return [
        {"id": s["id"], "start_time": s["start_time"], "end_time": s["end_time"]}
        for s in slots
    ]


# ── Scheduling suggestions ───────────────────────────────────────────

@router.post("/suggest")
async def suggest_times(payload: SuggestRequest):
    """Get suggested time slots for a new task/event."""
    conn = _get_default_connection()
    if conn is None or conn.connection_status != "connected":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No active Google Calendar connection.",
        )

    try:
        suggestions = _suggest_times(conn, payload.event_title, payload.estimated_duration_minutes)  # type: ignore[assignment]
    except CalendarServiceError as e:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(e))

    return [
        {
            "id": s["suggested_start"].isoformat(),
            "event_title": payload.event_title,
            "suggested_start_time": s["suggested_start"],
            "suggested_end_time": s["suggested_end"],
        }
        for s in suggestions
    ]


# ── Internal helpers ─────────────────────────────────────────────────

def _check_calendar_configured():
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Google Calendar is not configured.")


def _build_oauth_url(state: str) -> str:
    """Build Google OAuth authorization URL with PKCE."""
    code_verifier = __import__("secrets").token_urlsafe(48)[:128]
    import base64 as _b64, hashlib as _hmod

    code_challenge = _b64.urlsafe_b64encode(_hmod.sha256(code_verifier.encode()).digest()).rstrip(b"=").decode()

    params = {
        "client_id": settings.google_client_id,
        "response_type": "code",
        "scope": settings.google_calendar_scope,
        "redirect_uri": settings.google_redirect_uri,
        "state": state,
        "access_type": "offline",
        "prompt": "consent",
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }

    items = []
    for k, v in params.items():
        import requests as _rq
        items.append(f"{k}={_rq.utils.quote(str(v), safe='')}")
    return f"{settings.google_auth_url}?{'&'.join(items)}"


def __parse_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (ValueError, TypeError):
        return None


def _get_default_connection():  # type: ignore[type-arg]
    db = SessionLocal()
    try:
        conns = db.execute(
            select(CalendarConnection).where(
                CalendarConnection.provider == "google",
                CalendarConnection.connection_status == "connected",
            )
        ).scalars().all()
        return conns[0] if conns else None
    finally:
        db.close()


def _json_response(obj: dict) -> bytes:  # type: ignore[type-arg]
    return _jmod.dumps(obj, default=str).encode()
