"""Provider-independent AI service layer."""

from __future__ import annotations

from dataclasses import dataclass
from urllib.parse import urlsplit, urlunsplit

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.crypto import SecretDecryptionError, decrypt_secret
from backend.app.models.ai_config import UserAIConfig
from backend.app.services.ai.providers import (
    AnthropicProvider,
    BaseAIProvider,
    MockAIProvider,
    OpenAICompatibleProvider,
    ProviderUnavailable,
)
from backend.app.services.ai.schemas import AIBreakdownResult, AIChatResult, AIHealthStatus, AIParseResult

PROVIDER_DEFAULTS: dict[str, tuple[str, str]] = {
    # provider: (base_url, default_model)
    "openai": ("https://api.openai.com/v1", "gpt-4o-mini"),
    "groq": ("https://api.groq.com/openai/v1", "llama-3.3-70b-versatile"),
    "gemini": ("https://generativelanguage.googleapis.com/v1beta/openai", "gemini-3.8-flash"),
    "anthropic": ("https://api.anthropic.com", "claude-sonnet-4-5"),
    "ollama": ("http://127.0.0.1:11434/v1", "llama3.1"),
}

HOSTED_PROVIDERS = {"openai", "groq", "gemini"}
LOCAL_PROVIDERS = {"ollama"}


@dataclass(frozen=True)
class AIProviderConfig:
    provider: str
    model: str = ""
    base_url: str = ""
    api_key: str = ""
    enabled: bool = True


def _normalize_ollama_base_url(base_url: str) -> str:
    parts = urlsplit(base_url.strip().rstrip("/"))
    if parts.scheme and parts.netloc and not parts.path:
        return urlunsplit((parts.scheme, parts.netloc, "/v1", parts.query, parts.fragment))
    return base_url.strip().rstrip("/")


def effective_ai_model(provider: str, model: str | None) -> str:
    selected = (model or "").strip()
    if provider == "gemini" and selected.lower() == "gemini":
        selected = ""
    return selected or PROVIDER_DEFAULTS.get(provider, ("", ""))[1]


def _provider_name() -> str:
    return settings.ai_provider.strip().lower()


def _is_dev() -> bool:
    return settings.environment.strip().lower() in {"development", "dev", "local", "test"}


def status(config: AIProviderConfig | None = None) -> AIHealthStatus:
    if config is None:
        provider = _provider_name()
        model = settings.ai_model
        base_url = settings.ai_base_url
        api_key = settings.ai_api_key
        enabled = True
    else:
        provider = config.provider.strip().lower()
        model = config.model
        base_url = config.base_url
        api_key = config.api_key
        enabled = config.enabled

    if not enabled:
        return AIHealthStatus(
            available=False,
            provider=provider,
            model=model,
            dev_mode=False,
            message="AI is disabled for this account.",
        )
    if not provider:
        return AIHealthStatus(
            available=False,
            provider="",
            model="",
            dev_mode=False,
            message="AI is not configured. Set AI_PROVIDER to enable suggestions.",
        )
    if provider == "mock":
        if not _is_dev():
            return AIHealthStatus(
                available=False,
                provider="mock",
                model="rule-based-dev",
                dev_mode=True,
                message="Mock AI is only available in development.",
            )
        return AIHealthStatus(
            available=True,
            provider="mock",
            model="rule-based-dev",
            dev_mode=True,
            message="Development mode: suggestions come from a local rule-based parser, not a hosted model.",
        )
    if provider in HOSTED_PROVIDERS | {"anthropic"} and not api_key.strip():
        return AIHealthStatus(
            available=False,
            provider=provider,
            model=effective_ai_model(provider, model),
            dev_mode=False,
            message=f"An API key is required for the {provider} provider.",
        )
    if provider == "custom":
        if not base_url.strip() or not model.strip():
            return AIHealthStatus(
                available=False,
                provider=provider,
                model=model,
                dev_mode=False,
                message="Custom AI providers require a base URL and model.",
            )
        return AIHealthStatus(
            available=True,
            provider=provider,
            model=settings.ai_model,
            dev_mode=False,
            message="Custom OpenAI-compatible provider configured.",
        )
    if provider not in PROVIDER_DEFAULTS and provider != "custom":
        return AIHealthStatus(
            available=False,
            provider=provider,
            model=settings.ai_model,
            dev_mode=False,
            message=f"Unknown AI_PROVIDER '{provider}'.",
        )

    _, default_model = PROVIDER_DEFAULTS[provider]
    if provider == "ollama":
        base_url = base_url if not base_url else (base_url)
    return AIHealthStatus(
        available=True,
        provider=provider,
        model=effective_ai_model(provider, model),
        dev_mode=False,
        message=f"AI suggestions are enabled with the {provider} provider.",
    )


def _build_provider(config: AIProviderConfig | None = None) -> BaseAIProvider:
    health = status(config)
    if not health.available:
        raise ProviderUnavailable(health.message)

    provider = health.provider
    if provider == "mock":
        return MockAIProvider()

    if config is None:
        api_key = settings.ai_api_key.strip()
        base_url_override = settings.ai_base_url.strip()
        model_override = settings.ai_model.strip()
    else:
        api_key = config.api_key.strip()
        base_url_override = config.base_url.strip()
        model_override = config.model.strip()

    if provider == "custom":
        base_url = base_url_override
        model = model_override
    elif provider == "anthropic":
        base_url, default_model = PROVIDER_DEFAULTS[provider]
        base_url = base_url_override or base_url
        model = model_override or default_model
        return AnthropicProvider(
            api_key=api_key,
            base_url=base_url,
            model=model,
            timeout_seconds=max(1.0, min(settings.ai_timeout_seconds, 120.0)),
        )
    else:
        base_url, _ = PROVIDER_DEFAULTS[provider]
        if provider == "ollama":
            base_url = base_url_override or settings.ollama_base_url
            base_url = _normalize_ollama_base_url(base_url)
        model = effective_ai_model(provider, model_override)

    return OpenAICompatibleProvider(
        name=provider,
        base_url=base_url,
        api_key=api_key,
        model=model,
        timeout_seconds=max(1.0, min(settings.ai_timeout_seconds, 120.0)),
    )


def get_user_ai_config(db: Session, user_id: int) -> AIProviderConfig | None:
    row = db.execute(
        select(UserAIConfig).where(UserAIConfig.user_id == user_id)
    ).scalar_one_or_none()
    if row is None:
        return None
    api_key = ""
    if row.encrypted_api_key:
        try:
            api_key = decrypt_secret(row.encrypted_api_key)
        except SecretDecryptionError:
            api_key = ""
    return AIProviderConfig(
        provider=row.provider,
        model=row.model or "",
        base_url=row.base_url or "",
        api_key=api_key,
        enabled=row.enabled,
    )


class AIService:
    """Single entry point used by API routes and future assistant features."""

    def status(self, config: AIProviderConfig | None = None) -> AIHealthStatus:
        return status(config)

    async def parse_inbox(
        self,
        text: str,
        config: AIProviderConfig | None = None,
        tz_name: str | None = None,
    ) -> AIParseResult:
        provider = _build_provider(config)
        return await provider.parse_inbox(text, tz_name)

    async def chat(
        self,
        user_message: str,
        history: list[dict[str, str]],
        tasks: list[dict],
        config: AIProviderConfig | None = None,
        tz_name: str | None = None,
    ) -> AIChatResult:
        provider = _build_provider(config)
        return await provider.chat(user_message, history, tasks, tz_name)

    async def breakdown_task(
        self,
        title: str,
        description: str | None = None,
        config: AIProviderConfig | None = None,
    ) -> AIBreakdownResult:
        provider = _build_provider(config)
        return await provider.breakdown_task(title, description)


ai_service = AIService()
