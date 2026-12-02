"""Application settings."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg2://postgres:postgres@127.0.0.1:5433/adhd"
    secret_key: str = "dev-insecure-local-development-secret-key-123"
    environment: str = "development"

    frontend_url: str = "http://localhost:3000"
    backend_url: str = "http://localhost:8000"

    # In-memory rate limiting for auth, task writes, and AI endpoints.
    rate_limit_max_requests: int = 10
    rate_limit_window_seconds: int = 60

    # AI provider configuration. Empty AI_PROVIDER means AI features are disabled.
    ai_provider: str = ""
    ai_api_key: str = ""
    ai_model: str = ""
    ai_base_url: str = ""
    ollama_base_url: str = "http://127.0.0.1:11434/v1"
    ai_timeout_seconds: float = 30.0

    model_config = {"env_file": (".env", "backend/.env")}


settings = Settings()
