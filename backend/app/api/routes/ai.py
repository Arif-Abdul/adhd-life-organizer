"""AI suggestion endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user, get_db
from backend.app.core.rate_limit import limiter, limiter_key
from backend.app.core.crypto import encrypt_secret
from backend.app.models.ai_config import UserAIConfig
from backend.app.models.task import Task
from backend.app.models.user import User
from backend.app.services.ai.providers import ProviderResponseError, ProviderUnavailable
from backend.app.services.ai.schemas import AISubtask, AITask
from backend.app.services.ai.service import ai_service, effective_ai_model, get_user_ai_config

router = APIRouter(prefix="/ai", tags=["ai"])


class ParseInboxRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)

    @field_validator("text")
    @classmethod
    def _require_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("text must not be empty")
        return cleaned


class ParseInboxResponse(BaseModel):
    provider: str
    model: str
    dev_mode: bool
    tasks: list[AITask]


class BreakdownRequest(BaseModel):
    task_id: int | None = None
    title: str | None = Field(default=None, max_length=512)
    description: str | None = Field(default=None, max_length=4000)


class BreakdownResponse(BaseModel):
    provider: str
    model: str
    dev_mode: bool
    subtasks: list[AISubtask]


class AIConfigUpdate(BaseModel):
    provider: str = Field(pattern=r"^(openai|anthropic|gemini|groq|ollama|custom|mock)$")
    model: str | None = Field(default=None, max_length=255)
    base_url: str | None = Field(default=None, max_length=2048)
    api_key: str | None = Field(default=None, max_length=4096)
    enabled: bool = True


class AIConfigRead(BaseModel):
    provider: str
    model: str
    base_url: str
    api_key_configured: bool
    enabled: bool


@router.get("/config", response_model=AIConfigRead)
async def get_ai_config(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AIConfigRead:
    row = db.execute(
        select(UserAIConfig).where(UserAIConfig.user_id == user.id)
    ).scalar_one_or_none()
    if row is None:
        config = get_user_ai_config(db, user.id)
        health = ai_service.status(config)
        return AIConfigRead(
            provider=row.provider if row else (health.provider or ""),
            model=row.model if row and row.model else health.model,
            base_url=row.base_url if row and row.base_url else "",
            api_key_configured=bool(row and row.encrypted_api_key),
            enabled=row.enabled if row else health.available,
        )
    return AIConfigRead(
        provider=row.provider,
        model=effective_ai_model(row.provider, row.model),
        base_url=row.base_url if row.provider in {"ollama", "custom", "anthropic"} and row.base_url else "",
        api_key_configured=bool(row.encrypted_api_key),
        enabled=row.enabled,
    )


@router.put("/config", response_model=AIConfigRead)
async def update_ai_config(
    payload: AIConfigUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AIConfigRead:
    provider = payload.provider.strip().lower()
    model = effective_ai_model(provider, payload.model) or None
    base_url = (payload.base_url or "").strip() or None
    if provider in {"openai", "gemini", "groq"}:
        base_url = None

    row = db.execute(
        select(UserAIConfig).where(UserAIConfig.user_id == user.id)
    ).scalar_one_or_none()
    provider_changed = row is None or row.provider != provider
    has_api_key = (
        bool(payload.api_key.strip())
        if payload.api_key is not None
        else bool(row and row.encrypted_api_key and not provider_changed)
    )
    if provider in {"openai", "anthropic", "gemini", "groq"} and payload.enabled:
        if not has_api_key:
            raise HTTPException(status_code=400, detail=f"An API key is required for {provider}.")

    if row is None:
        row = UserAIConfig(user_id=user.id)
        db.add(row)
    elif provider_changed:
        row.encrypted_api_key = None

    row.provider = provider
    row.model = model
    row.base_url = base_url
    row.enabled = payload.enabled
    if payload.api_key is not None:
        cleaned = payload.api_key.strip()
        row.encrypted_api_key = encrypt_secret(cleaned) if cleaned else None

    db.commit()
    db.refresh(row)
    return AIConfigRead(
        provider=row.provider,
        model=effective_ai_model(row.provider, row.model),
        base_url=row.base_url if row.provider in {"ollama", "custom", "anthropic"} and row.base_url else "",
        api_key_configured=bool(row.encrypted_api_key),
        enabled=row.enabled,
    )


@router.delete("/config", status_code=204)
async def delete_ai_config(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    row = db.execute(
        select(UserAIConfig).where(UserAIConfig.user_id == user.id)
    ).scalar_one_or_none()
    if row is not None:
        db.delete(row)
        db.commit()


@router.get("/status")
async def ai_status(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    health = ai_service.status(get_user_ai_config(db, user.id))
    return health.model_dump()


@router.post("/parse-inbox", response_model=ParseInboxResponse)
async def parse_inbox(
    request: Request,
    payload: ParseInboxRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ParseInboxResponse:
    limiter.check(limiter_key(request))

    config = get_user_ai_config(db, user.id)
    health = ai_service.status(config)
    if not health.available:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=health.message)

    try:
        result = await ai_service.parse_inbox(payload.text, config, getattr(user, "timezone", None))
    except ProviderUnavailable as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except ProviderResponseError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return ParseInboxResponse(
        provider=health.provider,
        model=health.model,
        dev_mode=health.dev_mode,
        tasks=result.tasks,
    )


@router.post("/breakdown", response_model=BreakdownResponse)
async def breakdown_task(
    request: Request,
    payload: BreakdownRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> BreakdownResponse:
    limiter.check(limiter_key(request))

    title = (payload.title or "").strip()
    description = payload.description
    if payload.task_id is not None:
        task = db.get(Task, payload.task_id)
        if task is None or task.user_id != user.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
        title = task.title
        if description is None:
            description = task.description

    if not title:
        raise HTTPException(status_code=422, detail="A task title or task_id is required")

    config = get_user_ai_config(db, user.id)
    health = ai_service.status(config)
    if not health.available:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=health.message)

    try:
        result = await ai_service.breakdown_task(title, description, config)
    except ProviderUnavailable as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except ProviderResponseError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return BreakdownResponse(
        provider=health.provider,
        model=health.model,
        dev_mode=health.dev_mode,
        subtasks=result.subtasks,
    )
