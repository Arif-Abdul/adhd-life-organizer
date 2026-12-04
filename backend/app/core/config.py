"""Application settings."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg2://postgres:postgres@127.0.0.1:5433/adhd"
    secret_key: str = "dev-insecure-local-development-secret-key-123"
    environment: str = "development"

    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"
    # Comma-separated extra CORS origins (e.g. GitHub Pages URL)
    cors_origins: str = ""

    # In-memory rate limiting for auth, task writes, and AI endpoints.
    rate_limit_max_requests: int = 10
    rate_limit_window_seconds: int = 60

    # Google Calendar OAuth. Empty client id/secret disables calendar features.
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/v1/calendar/google/callback"
    google_auth_url: str = "https://accounts.google.com/o/oauth2/v2/auth"
    google_token_url: str = "https://oauth2.googleapis.com/token"
    google_revoke_url: str = "https://oauth2.googleapis.com/revoke"
    google_userinfo_url: str = "https://www.googleapis.com/oauth2/v3/userinfo"
    google_calendar_api_base: str = "https://www.googleapis.com/calendar/v3"
    google_calendar_scope: str = "openid email https://www.googleapis.com/auth/calendar.readonly"
    calendar_day_start_hour: int = 9
    calendar_day_end_hour: int = 18

    # AI provider configuration. Empty AI_PROVIDER means AI features are disabled.
    ai_provider: str = ""
    ai_api_key: str = ""
    ai_model: str = ""
    ai_base_url: str = ""
    ollama_base_url: str = "http://127.0.0.1:11434/v1"
    ai_timeout_seconds: float = 120.0

    model_config = {"env_file": (".env", "backend/.env")}


settings = Settings()
