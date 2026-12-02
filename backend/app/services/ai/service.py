"""Provider-independent AI service layer."""

from __future__ import annotations

from backend.app.core.config import settings
from backend.app.services.ai.providers import (
    BaseAIProvider,
    MockAIProvider,
    OpenAICompatibleProvider,
    ProviderUnavailable,
)
from backend.app.services.ai.schemas import AIHealthStatus, AIParseResult, AIChatResult

PROVIDER_DEFAULTS: dict[str, tuple[str, str]] = {
    # provider: (base_url, default_model)
    "openai": ("https://api.openai.com/v1", "gpt-4o-mini"),
    "groq": ("https://api.groq.com/openai/v1", "llama-3.3-70b-versatile"),
    "gemini": ("https://generativelanguage.googleapis.com/v1beta/openai", "gemini-2.0-flash"),
    "ollama": ("http://127.0.0.1:11434/v1", "llama3.1"),
}

HOSTED_PROVIDERS = {"openai", "groq", "gemini"}
LOCAL_PROVIDERS = {"ollama"}


def _provider_name() -> str:
    return settings.ai_provider.strip().lower()


def _is_dev() -> bool:
    return settings.environment.strip().lower() in {"development", "dev", "local", "test"}


def status() -> AIHealthStatus:
    provider = _provider_name()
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
    if provider in HOSTED_PROVIDERS and not settings.ai_api_key.strip():
        return AIHealthStatus(
            available=False,
            provider=provider,
            model=settings.ai_model or PROVIDER_DEFAULTS[provider][1],
            dev_mode=False,
            message=f"AI_API_KEY is required for the {provider} provider.",
        )
    if provider == "custom":
        if not settings.ai_base_url.strip() or not settings.ai_model.strip():
            return AIHealthStatus(
                available=False,
                provider=provider,
                model=settings.ai_model,
                dev_mode=False,
                message="Custom AI providers require AI_BASE_URL and AI_MODEL.",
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

    base_url, default_model = PROVIDER_DEFAULTS[provider]
    return AIHealthStatus(
        available=True,
        provider=provider,
        model=settings.ai_model or default_model,
        dev_mode=False,
        message=f"AI suggestions are enabled with the {provider} provider.",
    )


def _build_provider() -> BaseAIProvider:
    health = status()
    if not health.available:
        raise ProviderUnavailable(health.message)

    provider = health.provider
    if provider == "mock":
        return MockAIProvider()

    if provider == "custom":
        base_url = settings.ai_base_url.strip()
        model = settings.ai_model.strip()
    else:
        base_url, default_model = PROVIDER_DEFAULTS[provider]
        base_url = settings.ai_base_url.strip() or (settings.ollama_base_url if provider == "ollama" else base_url)
        model = settings.ai_model or default_model

    return OpenAICompatibleProvider(
        name=provider,
        base_url=base_url,
        api_key=settings.ai_api_key.strip(),
        model=model,
        timeout_seconds=max(1.0, min(settings.ai_timeout_seconds, 120.0)),
    )


class AIService:
    """Single entry point used by API routes and future assistant features."""

    def status(self) -> AIHealthStatus:
        return status()

    async def parse_inbox(self, text: str) -> AIParseResult:
        provider = _build_provider()
        return await provider.parse_inbox(text)

    async def chat(
        self,
        user_message: str,
        history: list[dict[str, str]],
        tasks: list[dict],
    ) -> AIChatResult:
        provider = _build_provider()
        return await provider.chat(user_message, history, tasks)


ai_service = AIService()
