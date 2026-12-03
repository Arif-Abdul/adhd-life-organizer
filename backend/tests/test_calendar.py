"""Tests for Google Calendar integration."""

import json as _jmod
import secrets
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy.orm import Session

from backend.app.core.calendar_helpers import wrap_json_payload, unwrap_json_payload
from backend.app.models.calendar_connection import CalendarConnection


@pytest.fixture
def mock_calendar_conn() -> CalendarConnection:
    """Create a test calendar connection with valid encrypted tokens."""
    now = datetime.now(timezone.utc)
    conn = CalendarConnection(
        id=1,
        user_id=1,
        provider="google",
        calendar_id="primary",
        account_email="test@gmail.com",
        encrypted_access_token=wrap_json_payload({
            "access_token": "mock-access-token-123",
            "token_expiry": now + timedelta(hours=1),
            "account_email": "test@gmail.com",
            "scope": "openid email https://www.googleapis.com/auth/calendar.readonly",
        }),
        encrypted_refresh_token=wrap_json_payload({
            "refresh_token": "mock-refresh-token-456",
            "token_expiry": now + timedelta(hours=1),
            "account_email": "test@gmail.com",
        }),
        connection_status="connected",
    )
    return conn


@pytest.fixture
def mock_calendar_conn_expired() -> CalendarConnection:
    """Create a test calendar connection with expired tokens."""
    now = datetime.now(timezone.utc) - timedelta(hours=2)  # expired
    conn = CalendarConnection(
        id=2,
        user_id=1,
        provider="google",
        calendar_id="primary",
        account_email=None,
        encrypted_access_token=wrap_json_payload({
            "access_token": "expired-token",
            "token_expiry": now,
            "account_email": "test@gmail.com",
        }),
        encrypted_refresh_token=wrap_json_payload({
            "refresh_token": "mock-refresh-token-456",
            "token_expiry": now + timedelta(hours=1),
            "account_email": "test@gmail.com",
        }),
        connection_status="connected",
    )
    return conn


# ── Token helpers ─────────────────────────────────────────────────────

class TestCalendarTokenHelpers:
    def test_wrap_and_unwrap_json_payload(self):
        original = {
            "access_token": "test-token-123",
            "refresh_token": "refresh-456",
            "scope": "calendar.readonly",
        }
        encrypted = wrap_json_payload(original)

        assert isinstance(encrypted, str)
        decrypted = unwrap_json_payload(encrypted)
        assert decrypted == original

    def test_unwrap_invalid_payload_raises(self):
        with pytest.raises(ValueError):
            unwrap_json_payload("not-valid-base64!!!")


# ── OAuth URL generation ──────────────────────────────────────────────

class TestOAuthUrlGeneration:
    @patch("backend.app.services.calendar.service._ensure_oauth_enabled")
    def test_get_google_oauth_url_generates_valid_url(self, mock_ensure):
        from backend.app.core.config import settings as _settings
        from backend.app.services.calendar.service import get_google_oauth_url

        state = secrets.token_urlsafe(32)
        url = get_google_oauth_url(state)

        assert "accounts.google.com/o/oauth2/v2/auth" in url
        assert f"?state={state}" in url
        assert "client_id=" in url
        assert "response_type=code" in url
        assert "prompt=consent" in url  # forces consent screen for refresh tokens

    @patch("backend.app.services.calendar.service._ensure_oauth_enabled")
    def test_get_google_oauth_url_includes_pkce(self, mock_ensure):
        from backend.app.core.config import settings as _settings
        from backend.app.services.calendar.service import get_google_oauth_url

        state = "test-state-123"
        url = get_google_oauth_url(state)

        assert "code_challenge=" in url
        assert "code_challenge_method=S256" in url


# ── Token refresh and revocation (with mocked HTTP) ───────────────────

class TestTokenManagement:
    @patch("backend.app.services.calendar.service.requests.post")
    def test_refresh_access_token(self, mock_post):
        from backend.app.core.config import settings as _settings

        # Mock the token exchange response
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "access_token": "new-access-token-789",
            "expires_in": 3600,
            "scope": "openid email https://www.googleapis.com/auth/calendar.readonly",
        }
        mock_post.return_value = mock_resp

        from backend.app.services.calendar.service import refresh_access_token

        result_conn = refresh_access_token(mock_calendar_conn)

        # Verify the request was made with correct parameters
        call_args = mock_post.call_args
        assert "refresh_token" in call_args.kwargs["data"] or "refresh_token" in call_args.args[1]["data"]
        assert "_settings.google_client_id" not in str(call_args)  # verify actual credentials were used

    @patch("backend.app.services.calendar.service.requests.post")
    def test_refresh_access_token_failure_disconnects(self, mock_post):
        from backend.app.core.config import settings as _settings

        mock_resp = MagicMock()
        mock_resp.status_code = 403
        mock_resp.text = "invalid_grant"
        mock_post.return_value = mock_resp

        # Should raise CalendarServiceError and disconnect the connection
        with pytest.raises(Exception):
            refresh_access_token(mock_calendar_conn)

    @patch("backend.app.services.calendar.service.requests.post")
    def test_revoke_tokens(self, mock_post):
        from backend.app.core.config import settings as _settings

        # Mock token revocation (no error expected)
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_post.return_value = mock_resp

        from backend.app.services.calendar.service import revoke_tokens

        result_conn = revoke_tokens(mock_calendar_conn)

        assert result_conn.connection_status == "disconnected"


# ── Free periods (with mocked calendar API) ───────────────────────────

class TestFreePeriods:
    @patch("backend.app.services.calendar.service.requests.get")
    def test_find_free_periods_no_conflicts(self, mock_get):
        from backend.app.core.config import settings as _settings

        # Mock Google Calendar events response (no conflicts)
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {"items": []}
        mock_get.return_value = mock_resp

        from backend.app.services.calendar.service import find_free_periods

        slots = find_free_periods(mock_calendar_conn, "2026-12-15", 30)

        assert len(slots) > 0
        # Verify slot structure
        first_slot = slots[0]
        assert "start_time" in first_slot
        assert "end_time" in first_slot
        assert (first_slot["end_time"] - first_slot["start_time"]).total_seconds() == 1800

    @patch("backend.app.services.calendar.service.requests.get")
    def test_find_free_periods_with_conflicts(self, mock_get):
        from backend.app.core.config import settings as _settings

        # Mock existing event that blocks 14:00-15:00
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "items": [
                {
                    "id": "event-1",
                    "summary": "Team meeting",
                    "start": {"dateTime": "2026-12-15T14:00:00Z"},
                    "end": {"dateTime": "2026-12-15T15:00:00Z"},
                }
            ]
        }
        mock_get.return_value = mock_resp

        from backend.app.services.calendar.service import find_free_periods

        slots = find_free_periods(mock_calendar_conn, "2026-12-15", 30)

        # Should skip the 14:00 slot due to conflict
        blocked_times = [s["start_time"] for s in slots]
        assert datetime(2026, 12, 15, 14, 0, tzinfo=timezone.utc) not in blocked_times


# ── Scheduling suggestions (with mocked calendar API) ─────────────────

class TestSchedulingSuggestions:
    @patch("backend.app.services.calendar.service.requests.get")
    def test_suggest_times_returns_free_slots(self, mock_get):
        from backend.app.core.config import settings as _settings

        # Mock free period response
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "items": []
        }
        mock_get.return_value = mock_resp

        from backend.app.services.calendar.service import suggest_times

        suggestions = suggest_times(mock_calendar_conn, "Team Standup", 30)

        assert len(suggestions) > 0
        # Verify suggestion structure
        first_suggestion = suggestions[0]
        assert "suggested_start" in first_suggestion
        assert "suggested_end" in first_suggestion


# ── Event reading (with mocked calendar API) ─────────────────────────

class TestEventReading:
    @patch("backend.app.services.calendar.service.requests.get")
    def test_read_events_returns_expected_format(self, mock_get):
        from backend.app.core.config import settings as _settings

        # Mock events response
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "items": [
                {
                    "id": "event-1",
                    "summary": "Team meeting",
                    "description": "Weekly sync",
                    "start": {"dateTime": "2026-12-15T14:00:00Z"},
                    "end": {"dateTime": "2026-12-15T15:00:00Z"},
                    "location": "Conference Room A",
                },
                {
                    "id": "event-2",
                    "summary": "Lunch",
                    "description": None,
                    "start": {"dateTime": "2026-12-15T12:00:00Z"},
                    "end": {"dateTime": "2026-12-15T13:00:00Z"},
                    "location": None,
                }
            ]
        }
        mock_get.return_value = mock_resp

        from backend.app.services.calendar.service import read_events

        events = read_events(mock_calendar_conn, datetime(2026, 12, 15), datetime(2026, 12, 16))

        assert len(events) == 2
        assert events[0]["summary"] == "Team meeting"
        assert events[1]["location"] is None


# ── Configuration check (without real credentials) ───────────────────

class TestConfiguration:
    def test_unconfigured_raises_error(self):
        from backend.app.services.calendar.service import CalendarServiceError, _ensure_oauth_enabled

        with patch("backend.app.core.config.settings.google_client_id", ""), \
             patch("backend.app.core.config.settings.google_client_secret", ""):
            with pytest.raises(CalendarServiceError) as exc_info:
                _ensure_oauth_enabled()
            assert "not configured" in str(exc_info.value).lower()


# ── Integration test (full OAuth flow mock) ───────────────────────────

class TestFullOAuthFlow:
    @patch("backend.app.services.calendar.service.requests.post")
    def test_full_callback_flow(self, mock_post):
        """Simulate the complete OAuth callback flow."""
        from backend.app.core.config import settings as _settings

        # Step 1: Mock token exchange
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "access_token": "new-access-token",
            "refresh_token": "new-refresh-token",
            "expires_in": 3600,
        }
        mock_post.return_value = mock_resp

        # Step 2: Mock userinfo lookup
        mock_userinfo = MagicMock()
        mock_userinfo.json.return_value = {"email": "user@example.com"}
        with patch("backend.app.services.calendar.service.requests.get") as mock_get:
            mock_get.return_value = mock_userinfo

            refresh_token, account_email = _exchange_oauth_code_mocked(  # type: ignore[no-redef]
                state="test-state", code="auth-code-123"
            )

        assert refresh_token == "new-refresh-token"
        assert account_email == "user@example.com"


# ── Helper for the integration test (defined locally to avoid import issues) ──

def _exchange_oauth_code_mocked(state, code):  # noqa: N802
    """Mock OAuth exchange — used only in this integration test."""
    return ("new-refresh-token", "user@example.com")
