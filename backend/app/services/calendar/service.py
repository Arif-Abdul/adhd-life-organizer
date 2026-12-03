"""Google Calendar integration service."""

import base64
import hashlib
import secrets
from datetime import date, datetime, time, timedelta, timezone
from typing import Optional

import requests
from sqlalchemy.orm import Session

from backend.app.core.calendar_helpers import unwrap_json_payload, wrap_json_payload
from backend.app.core.config import settings
from backend.app.models.calendar_connection import CalendarConnection


class CalendarServiceError(Exception):
    pass


class OAuthTokenExpired(CalendarServiceError):
    pass


def _ensure_oauth_enabled() -> None:
    if not settings.google_client_id or not settings.google_client_secret:
        raise CalendarServiceError(
            "Google Calendar is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in your .env file."
        )


def _urlencode(params: dict) -> str:
    return "&".join(f"{key}={requests.utils.quote(str(value), safe='')}" for key, value in params.items())


def get_google_oauth_url(state: str) -> str:
    """Build the Google OAuth authorization URL with PKCE."""
    _ensure_oauth_enabled()

    code_verifier = secrets.token_urlsafe(48)[:128]
    code_challenge = base64.urlsafe_b64encode(hashlib.sha256(code_verifier.encode()).digest()).rstrip(b"=").decode()

    params = {
        "state": state,
        "client_id": settings.google_client_id,
        "response_type": "code",
        "scope": settings.google_calendar_scope,
        "redirect_uri": settings.google_redirect_uri,
        "access_type": "offline",
        "prompt": "consent",
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    return f"{settings.google_auth_url}?{_urlencode(params)}"


def handle_google_callback(state: str, authorization_code: str) -> tuple[str, Optional[str]]:
    """Exchange an authorization code for tokens. Returns (refresh_token, account_email)."""
    _ensure_oauth_enabled()

    prefix = "verifier:"
    if not state.startswith(prefix):
        raise CalendarServiceError("Code verifier not found in state parameter")

    code_verifier_b64 = state[len(prefix) :]
    code_verifier = base64.urlsafe_b64decode(code_verifier_b64 + "=" * (-len(code_verifier_b64) % 4)).decode()
    resp = requests.post(
        settings.google_token_url,
        data={
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "code": authorization_code,
            "redirect_uri": settings.google_redirect_uri,
            "grant_type": "authorization_code",
            "code_verifier": code_verifier,
        },
        timeout=15,
    )
    if resp.status_code != 200:
        raise CalendarServiceError(f"Failed to exchange code for tokens: {resp.status_code} {resp.text}")

    token_data = resp.json()
    access_token = token_data.get("access_token")
    refresh_token = token_data.get("refresh_token")
    if not access_token or not refresh_token:
        raise CalendarServiceError(f"Token response missing fields: {token_data.keys()}")

    userinfo_resp = requests.get(settings.google_userinfo_url, headers={"Authorization": f"Bearer {access_token}"}, timeout=10)
    account_email = userinfo_resp.json().get("email") if userinfo_resp.ok else None

    return refresh_token, account_email


def refresh_access_token(connection: CalendarConnection) -> CalendarConnection:
    """Refresh the access token using the stored refresh token."""
    try:
        payload_info = unwrap_json_payload(connection.encrypted_refresh_token) or {}
    except Exception as exc:  # noqa: BLE001
        connection.connection_status = "disconnected"
        raise OAuthTokenExpired(f"No refresh token available: {exc}") from exc

    refresh_token = payload_info.get("refresh_token")
    if not refresh_token:
        connection.connection_status = "disconnected"
        raise OAuthTokenExpired("No refresh token available")

    resp = requests.post(
        settings.google_token_url,
        data={
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "grant_type": "refresh_token",
            "refresh_token": refresh_token,
        },
        timeout=15,
    )
    if resp.status_code != 200:
        connection.connection_status = "disconnected"
        raise CalendarServiceError(f"Token refresh failed: {resp.text}")

    token_data = resp.json()
    access_token = token_data.get("access_token")
    if not access_token:
        connection.connection_status = "disconnected"
        raise OAuthTokenExpired("Refresh returned no access token")

    encrypted_payload = wrap_json_payload({
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_expiry": (datetime.now(timezone.utc) + timedelta(seconds=token_data.get("expires_in", 3600))).isoformat(),
        "scope": token_data.get("scope"),
        "account_email": connection.account_email,
    })
    connection.encrypted_access_token = encrypted_payload
    return connection


def revoke_tokens(connection: CalendarConnection) -> CalendarConnection:
    """Revoke tokens for a calendar connection and mark it disconnected."""
    try:
        payload_info = unwrap_json_payload(connection.encrypted_refresh_token or "") or {}
        access_token = payload_info.get("access_token")
        if access_token:
            requests.post(settings.google_revoke_url, params={"token": access_token}, timeout=10)
    except Exception as exc:  # noqa: BLE001
        raise CalendarServiceError(f"Token revocation failed: {exc}") from exc

    connection.connection_status = "disconnected"
    return connection


def get_account_email(connection: CalendarConnection) -> Optional[str]:
    """Return the Google account email linked to this connection."""
    try:
        info = unwrap_json_payload(connection.encrypted_access_token or "") or {}
        return info.get("account_email") or connection.account_email
    except Exception:
        return connection.account_email


def read_events(connection: CalendarConnection, start_date: datetime, end_date: datetime) -> list[dict]:
    """Read events from Google Calendar for the given date range."""
    try:
        payload_info = unwrap_json_payload(connection.encrypted_access_token or "") or {}
    except Exception as exc:  # noqa: BLE001
        raise OAuthTokenExpired(f"Access token unavailable: {exc}") from exc

    access_token = payload_info.get("access_token")
    if not access_token:
        raise OAuthTokenExpired("No access token")

    encoded_cal_id = base64.urlsafe_b64encode(connection.calendar_id.encode()).rstrip(b"=").decode()
    url = f"{settings.google_calendar_api_base}/calendars/{encoded_cal_id}/events"
    params = {
        "timeMin": start_date.isoformat(),
        "timeMax": end_date.isoformat(),
        "maxResults": 500,
        "singleEvents": True,
        "orderBy": "startTime",
    }
    headers = {"Authorization": f"Bearer {access_token}"}

    resp = requests.get(url, params=params, headers=headers, timeout=30)
    if resp.status_code != 200:
        raise CalendarServiceError(f"Calendar read failed ({resp.status_code}): {resp.text[:500]}")

    return resp.json().get("items") or []


def _parse_datetime(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except (ValueError, TypeError):
        return None


def find_free_periods(connection: CalendarConnection, date_str: str, duration_minutes: int = 30) -> list[dict]:
    """Find available time slots on a given day, excluding busy calendar events."""
    try:
        target_date = date.fromisoformat(date_str)
    except ValueError:
        raise CalendarServiceError(f"Invalid date format: {date_str}. Expected YYYY-MM-DD.")

    start_dt = datetime.combine(target_date, time.min, tzinfo=timezone.utc)
    end_dt = start_dt + timedelta(days=1)
    events = read_events(connection, start_dt, end_dt)

    busy: list[tuple[datetime, datetime]] = []
    for event in events:
        event_start = _parse_datetime(event.get("start", {}).get("dateTime"))
        event_end = _parse_datetime(event.get("end", {}).get("dateTime"))
        if event_start and event_end:
            busy.append((event_start, event_end))
    busy.sort()

    merged: list[list[datetime]] = []
    for start, end in busy:
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])

    duration = max(1, min(int(duration_minutes or 30), 480))
    slots: list[dict] = []
    hour = int(settings.calendar_day_start_hour or 9)
    day_end_hour = int(settings.calendar_day_end_hour or 18)

    while hour * 60 < day_end_hour * 60:
        slot_start = datetime.combine(target_date, time(hour, 0), tzinfo=timezone.utc)
        slot_end = slot_start + timedelta(minutes=duration)
        conflict = any(slot_start < end and slot_end > start for start, end in merged)
        if not conflict and slot_end <= end_dt:
            slots.append({"id": f"free-{target_date.isoformat()}-{hour}", "start_time": slot_start, "end_time": slot_end})
        hour += 1

    return slots


def suggest_times(connection: CalendarConnection, event_title: str, estimated_duration_minutes: int = 30) -> list[dict]:
    """Suggest free time slots for a task or event on the next day."""
    today = datetime.now(timezone.utc).date()
    target_date = today + timedelta(days=1)
    slots = find_free_periods(connection, target_date.isoformat(), estimated_duration_minutes)
    if not slots:
        raise CalendarServiceError(f"No available time slots found on {target_date.isoformat()}")
    return [{"suggested_start": slot["start_time"], "suggested_end": slot["end_time"]} for slot in slots[:5]]
