"""Tests for Google Calendar integration."""

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch

import base64
import pytest

from backend.app.core.calendar_helpers import wrap_json_payload, unwrap_json_payload
from backend.app.models.calendar_connection import CalendarConnection


@pytest.fixture
def mock_calendar_conn() -> CalendarConnection:
    """Create a test calendar connection with valid encrypted tokens."""
    now = datetime.now(timezone.utc)
    return CalendarConnection(
        id=1,
        user_id=1,
        provider="google",
        calendar_id="primary",
        account_email="test@gmail.com",
        encrypted_access_token=wrap_json_payload({
            "access_token": "mock-access-token-123",
            "token_expiry": (now + timedelta(hours=1)).isoformat(),
            "account_email": "test@gmail.com",
            "scope": "openid email https://www.googleapis.com/auth/calendar.readonly",
        }),
        encrypted_refresh_token=wrap_json_payload({
            "refresh_token": "mock-refresh-token-456",
            "token_expiry": (now + timedelta(hours=1)).isoformat(),
            "account_email": "test@gmail.com",
        }),
        connection_status="connected",
    )


class TestCalendarTokenHelpers:
    def test_wrap_and_unwrap_json_payload(self) -> None:
        original = {
            "access_token": "test-token-123",
            "refresh_token": "refresh-456",
            "scope": "calendar.readonly",
        }
        encrypted = wrap_json_payload(original)
        assert isinstance(encrypted, str)
        assert unwrap_json_payload(encrypted) == original

    def test_unwrap_invalid_payload_raises(self) -> None:
        with pytest.raises(ValueError):
            unwrap_json_payload("not-valid-base64!!!")


class TestOAuthUrlGeneration:
    @patch("backend.app.services.calendar.service._ensure_oauth_enabled")
    def test_get_google_oauth_url_generates_valid_url(self, mock_ensure) -> None:
        from backend.app.services.calendar.service import get_google_oauth_url

        state = "test-state-123"
        url = get_google_oauth_url(state)

        assert "accounts.google.com/o/oauth2/v2/auth" in url
        assert f"state={state}" in url
        assert "client_id=" in url
        assert "response_type=code" in url
        assert "prompt=consent" in url

    @patch("backend.app.services.calendar.service._ensure_oauth_enabled")
    def test_get_google_oauth_url_includes_pkce(self, mock_ensure) -> None:
        from backend.app.services.calendar.service import get_google_oauth_url

        url = get_google_oauth_url("test-state-123")
        assert "code_challenge=" in url
        assert "code_challenge_method=S256" in url


class TestTokenManagement:
    @patch("backend.app.services.calendar.service.requests.post")
    def test_refresh_access_token(self, mock_post, mock_calendar_conn) -> None:
        from backend.app.services.calendar.service import refresh_access_token

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "access_token": "new-access-token-789",
            "expires_in": 3600,
            "scope": "openid email https://www.googleapis.com/auth/calendar.readonly",
        }
        mock_post.return_value = mock_resp

        result = refresh_access_token(mock_calendar_conn)

        call_args = mock_post.call_args
        assert "refresh_token" in call_args.kwargs["data"]
        assert result.connection_status == "connected"

    @patch("backend.app.services.calendar.service.requests.post")
    def test_refresh_access_token_failure_disconnects(self, mock_post, mock_calendar_conn) -> None:
        from backend.app.services.calendar.service import CalendarServiceError, refresh_access_token

        mock_resp = MagicMock()
        mock_resp.status_code = 403
        mock_resp.text = "invalid_grant"
        mock_post.return_value = mock_resp

        with pytest.raises(CalendarServiceError):
            refresh_access_token(mock_calendar_conn)

        assert mock_calendar_conn.connection_status == "disconnected"

    @patch("backend.app.services.calendar.service.requests.post")
    def test_revoke_tokens(self, mock_post, mock_calendar_conn) -> None:
        from backend.app.services.calendar.service import revoke_tokens

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_post.return_value = mock_resp

        result = revoke_tokens(mock_calendar_conn)
        assert result.connection_status == "disconnected"


class TestFreePeriods:
    @patch("backend.app.services.calendar.service.requests.get")
    def test_find_free_periods_no_conflicts(self, mock_get, mock_calendar_conn) -> None:
        from backend.app.services.calendar.service import find_free_periods

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {"items": []}
        mock_get.return_value = mock_resp

        slots = find_free_periods(mock_calendar_conn, "2026-12-15", 30)

        assert len(slots) > 0
        first_slot = slots[0]
        assert "start_time" in first_slot
        assert "end_time" in first_slot
        assert (first_slot["end_time"] - first_slot["start_time"]).total_seconds() == 1800

    @patch("backend.app.services.calendar.service.requests.get")
    def test_find_free_periods_with_conflicts(self, mock_get, mock_calendar_conn) -> None:
        from backend.app.services.calendar.service import find_free_periods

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

        slots = find_free_periods(mock_calendar_conn, "2026-12-15", 30)

        busy_start = datetime(2026, 12, 15, 14, 0, tzinfo=timezone.utc)
        busy_end = datetime(2026, 12, 15, 15, 0, tzinfo=timezone.utc)
        for slot in slots:
            assert not (slot["start_time"] < busy_end and slot["end_time"] > busy_start)


class TestSchedulingSuggestions:
    @patch("backend.app.services.calendar.service.requests.get")
    def test_suggest_times_returns_free_slots(self, mock_get, mock_calendar_conn) -> None:
        from backend.app.services.calendar.service import suggest_times

        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {"items": []}
        mock_get.return_value = mock_resp

        suggestions = suggest_times(mock_calendar_conn, "Team Standup", 30)

        assert len(suggestions) > 0
        first_suggestion = suggestions[0]
        assert "suggested_start" in first_suggestion
        assert "suggested_end" in first_suggestion


class TestEventReading:
    @patch("backend.app.services.calendar.service.requests.get")
    def test_read_events_returns_expected_format(self, mock_get, mock_calendar_conn) -> None:
        from backend.app.services.calendar.service import read_events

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
                },
            ]
        }
        mock_get.return_value = mock_resp

        events = read_events(mock_calendar_conn, datetime(2026, 12, 15), datetime(2026, 12, 16))

        assert len(events) == 2
        assert events[0]["summary"] == "Team meeting"
        assert events[1]["location"] is None


class TestConfiguration:
    def test_unconfigured_raises_error(self) -> None:
        from backend.app.services.calendar.service import CalendarServiceError, _ensure_oauth_enabled

        with (
            patch("backend.app.core.config.settings.google_client_id", ""),
            patch("backend.app.core.config.settings.google_client_secret", ""),
        ):
            with pytest.raises(CalendarServiceError) as exc_info:
                _ensure_oauth_enabled()
            assert "not configured" in str(exc_info.value).lower()


class TestFullOAuthFlow:
    @patch("backend.app.services.calendar.service._ensure_oauth_enabled")
    @patch("backend.app.services.calendar.service.requests.get")
    @patch("backend.app.services.calendar.service.requests.post")
    def test_full_callback_flow(self, mock_post, mock_get, mock_ensure) -> None:
        from backend.app.services.calendar.service import handle_google_callback

        verifier = base64.urlsafe_b64encode(b"test-verifier-value").rstrip(b"=").decode()
        state = f"verifier:{verifier}"

        mock_post.return_value = MagicMock(status_code=200, json=lambda: {"access_token": "new-access-token", "refresh_token": "new-refresh-token", "expires_in": 3600})
        mock_get.return_value = MagicMock(ok=True, json=lambda: {"email": "user@example.com"})

        refresh_token, account_email = handle_google_callback(state, "auth-code-123")

        assert refresh_token == "new-refresh-token"
        assert account_email == "user@example.com"
