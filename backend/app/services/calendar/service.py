"""Google Calendar integration service."""

from datetime import date as _date, datetime, timedelta, timezone
from typing import Optional

import base64 as _b64
import hashlib as _hmod
import json as _jmod
import requests
from sqlalchemy.orm import Session

from backend.app.core.calendar_helpers import unwrap_json_payload
from backend.app.core.config import settings
from backend.app.models.calendar_connection import CalendarConnection


def _ensure_oauth_enabled() -> None:
    """Raise if Google OAuth credentials are not configured."""
    if not settings.google_client_id or not settings.google_client_secret:
        raise CalendarServiceError(
            "Google Calendar is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file."
        )


class CalendarServiceError(Exception):
    pass


class OAuthTokenExpired(CalendarServiceError):
    pass


# ── Persistence helpers ───────────────────────────────────────────────

def _commit_changes(connection: CalendarConnection, **kwargs) -> None:
    """Apply attribute changes and persist via the calling session."""
    for attr, value in kwargs.items():
        setattr(connection, attr, value)


# ── OAuth token management ───────────────────────────────────────────

def get_google_oauth_url(state: str) -> str:
    """Build the Google OAuth authorization URL with PKCE."""
    _ensure_oauth_enabled()

    code_verifier = __import__("secrets").token_urlsafe(48)[:128]  # max length for S256
    code_challenge = _b64.urlsafe_b64encode(_hmod.sha256(code_verifier.encode()).digest()).rstrip(b"=").decode()
    code_challenge_method = "S256"

    params = {
        "client_id": settings.google_client_id,
        "response_type": "code",
        "scope": settings.google_calendar_scope,
        "redirect_uri": settings.google_redirect_uri,
        "state": state,
        "access_type": "offline",  # request refresh token
        "prompt": "consent",       # force consent screen so we get refresh token
        "code_challenge": code_challenge,
        "code_challenge_method": code_challenge_method,
    }

    return f"{settings.google_auth_url}?{_urlencode(params)}"


def _urlencode(dict_: dict) -> str:
    import requests as _rq
    items = []
    for k, v in dict_.items():
        items.append(f"{k}={_rq.utils.quote(str(v), safe='')}")
    return "&".join(items)


def handle_google_callback(state: str, authorization_code: str):
    """Exchange an OAuth code for access/refresh tokens. Returns (refresh_token, account_email)."""
    _ensure_oauth_enabled()

    # Extract verifier from state: format is 'verifier:<base64url_encoded_verifier>'
    prefix = "verifier:"
    if not state.startswith(prefix):
        raise CalendarServiceError("Code verifier not found in state parameter")

    code_verifier = _b64.urlsafe_b64decode(state[len(prefix):]).decode()

    payload = {
        "client_id": settings.google_client_id,
        "client_secret": settings.google_client_secret,
        "code": authorization_code,
        "redirect_uri": settings.google_redirect_uri,
        "grant_type": "authorization_code",
        "code_verifier": code_verifier,
    }

    resp = requests.post(settings.google_token_url, data=payload, timeout=15)
    if resp.status_code != 200:
        raise CalendarServiceError(f"Failed to exchange code for tokens: {resp.status_code} {resp.text}")

    token_data = resp.json()
    access_token = token_data.get("access_token")
    refresh_token = token_data.get("refresh_token")
    if not access_token or not refresh_token:
        raise CalendarServiceError(f"Token response missing fields: {token_data.keys()}")

    # Fetch the linked Google account email
    userinfo_resp = requests.get(settings.google_userinfo_url, headers={"Authorization": f"Bearer {access_token}"}, timeout=10)
    account_email = userinfo_resp.json().get("email") if userinfo_resp.ok else None

    return refresh_token, account_email


def refresh_access_token(connection: CalendarConnection):
    """Refresh the access token using the stored refresh token."""
    try:
        payload_info = unwrap_json_payload(connection.encrypted_refresh_token)  # type: ignore[arg-type]
    except Exception as exc:  # noqa: BLE001
        connection.connection_status = "disconnected"
        _commit_changes(connection)
        raise OAuthTokenExpired(f"No refresh token available: {exc}") from exc

    if not payload_info.get("refresh_token"):
        connection.connection_status = "disconnected"
        _commit_changes(connection)
        raise OAuthTokenExpired("No refresh token available")

    resp = requests.post(
        settings.google_token_url,
        data={
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "grant_type": "refresh_token",
            "refresh_token": payload_info["refresh_token"],
        },
        timeout=15,
    )
    if resp.status_code != 200:
        connection.connection_status = "disconnected"
        _commit_changes(connection)
        raise CalendarServiceError(f"Token refresh failed: {resp.text}")

    token_data = resp.json()
    access_token = token_data.get("access_token")
    if not access_token:
        connection.connection_status = "disconnected"
        _commit_changes(connection)
        raise OAuthTokenExpired("Refresh returned no access token")

    # Store updated tokens
    encrypted_payload = wrap_json_payload({
        "access_token": access_token,
        "refresh_token": payload_info.get("refresh_token"),  # keep same refresh token
        "token_expiry": datetime.now(timezone.utc) + timedelta(seconds=token_data.get("expires_in", 3600)),
        "scope": token_data.get("scope"),
        "account_email": connection.account_email,
    })

    _commit_changes(connection, encrypted_access_token=encrypted_payload)


def revoke_tokens(connection: CalendarConnection):
    """Revoke all tokens for a calendar connection."""
    try:
        payload_info = unwrap_json_payload(  # type: ignore[arg-type]
            connection.encrypted_refresh_token or ""
        )
        if payload_info.get("access_token"):
            requests.post(settings.google_revoke_url, params={"token": payload_info["access_token"]}, timeout=10)
    except Exception as exc:  # noqa: BLE001
        raise CalendarServiceError(f"Token revocation failed: {exc}") from exc

    connection.connection_status = "disconnected"
    _commit_changes(connection)


def get_account_email(connection: CalendarConnection) -> str | None:
    """Return the Google account email linked to this connection."""
    try:
        info = unwrap_json_payload(  # type: ignore[arg-type]
            connection.encrypted_access_token or ""
        )
        return info.get("account_email") or connection.account_email
    except Exception:
        return connection.account_email


# ── Calendar API helpers ─────────────────────────────────────────────

def read_events(
    connection: CalendarConnection,
    start_date: datetime,
    end_date: datetime,
) -> list[dict]:
    """Read events from Google Calendar for the given date range."""
    try:
        payload_info = unwrap_json_payload(connection.encrypted_access_token)  # type: ignore[arg-type]
    except Exception as exc:  # noqa: BLE001
        raise OAuthTokenExpired(f"Access token unavailable: {exc}") from exc

    if not payload_info.get("access_token"):
        raise OAuthTokenExpired("No access token")

    encoded_cal_id = _b64.urlsafe_b64encode(connection.calendar_id.encode()).rstrip(b"=").decode()
    url = f"{settings.google_calendar_api_base}/calendars/{encoded_cal_id}/events"
    params = {
        "timeMin": start_date.isoformat(),
        "timeMax": end_date.isoformat(),
        "maxResults": 500,
        "singleEvents": True,
        "orderBy": "startTime",
    }
    headers = {"Authorization": f"Bearer {payload_info['access_token']}"}

    resp = requests.get(url, params=params, headers=headers, timeout=30)
    if resp.status_code != 200:
        raise CalendarServiceError(f"Calendar read failed ({resp.status_code}): {resp.text[:500]}")

    return resp.json().get("items", [])


def find_free_periods(
    connection: CalendarConnection,
    date_str: str,
    duration_minutes: int = 30,
) -> list[dict]:
    """Find available time slots on a given day by checking existing events."""
    try:
        target_date = _date.fromisoformat(date_str.replace("Z", "")) if "T" in date_str else _date.fromisoformat(date_str)
    except ValueError:
        raise CalendarServiceError(f"Invalid date format: {date_str}. Expected YYYY-MM-DD.")

    start_dt = datetime.combine(target_date, datetime.min.time(), tzinfo=timezone.utc)
    end_dt = start_dt + timedelta(days=1)  # one full day range

    events = read_events(connection, start_dt, end_dt)

    slots: list[dict] = []
    current_hour = settings.calendar_day_start_hour or 9
    max_end_hour = (settings.calendar_day_end_hour or 18) + (duration_minutes // 60)

    while current_hour < max_end_hour:
        slot_start_dt = datetime.combine(target_date, datetime(current_hour, 0), tzinfo=timezone.utc)
        slot_end_dt = slot_start_dt + timedelta(minutes=duration_minutes)

        # Check for conflicts
        conflict = False
        for event in events:
            event_start = _parse_time(event.get("start", {}).get("dateTime"))
            event_end = _parse_time(event.get("end", {}).get("dateTime"))
            if slot_start_dt < event_end and slot_end_dt > event_start:
                conflict = True
                break

        if not conflict and slot_start_dt <= end_dt - timedelta(minutes=duration_minutes):
            slots.append({
                "id": f"free-{target_date.isoformat()}-{current_hour}",
                "start_time": slot_start_dt,
                "end_time": slot_end_dt,
            })

        current_hour += 1

    return slots


def suggest_times(
    connection: CalendarConnection,
    event_title: str,
    estimated_duration_minutes: int = 30,
) -> list[dict]:
    """Suggest available times for a new task/event on the next business day."""
    import calendar as _cal

    try:
        today = datetime.now(timezone.utc).date()
    except Exception:
        today = datetime.utcnow().date()

    # Find next business day (Mon-Fri)
    while True:
        target_date = today + timedelta(days=1)
        if _cal.weekday(target_date.isoweekday()) < 5:  # Mon-Fri = weekday < 5
            break
        today += timedelta(days=6)

    date_str = target_date.isoformat()
    slots = find_free_periods(connection, date_str, estimated_duration_minutes)

    if slots:
        return [{"suggested_start": slot["start_time"], "suggested_end": slot["end_time"]} for slot in slots[:5]]

    # Fallback: try 15-minute increments
    fallback_slots = find_free_periods(connection, date_str, 15)
    if fallback_slots:
        return [{"suggested_start": s["start_time"], "suggested_end": s["end_time"]} for s in fallback_slots[:3]]

    raise CalendarServiceError(f"No available time slots found on {date_str}")


def _parse_time(value: str | None) -> Optional[datetime]:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (ValueError, TypeError):
        return None
