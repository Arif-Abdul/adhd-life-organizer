"""Application settings."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg2://postgres:postgres@127.0.0.1:5433/adhd"
    secret_key: str = "dev-insecure-local-development-secret-key-123"
    environment: str = "development"

    model_config = {"env_file": ".env"}


settings = Settings()
