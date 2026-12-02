"""AI suggestion endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, field_validator

from backend.app.api.deps import get_current_user
from backend.app.core.rate_limit import limiter, limiter_key
from backend.app.models.user import User
from backend.app.services.ai.providers import ProviderResponseError, ProviderUnavailable
from backend.app.services.ai.schemas import AITask
from backend.app.services.ai.service import ai_service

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


@router.get("/status")
async def ai_status(user: User = Depends(get_current_user)) -> dict:
    del user  # authentication only
    health = ai_service.status()
    return health.model_dump()


@router.post("/parse-inbox", response_model=ParseInboxResponse)
async def parse_inbox(
    request: Request,
    payload: ParseInboxRequest,
    user: User = Depends(get_current_user),
) -> ParseInboxResponse:
    del user  # authentication only; parsing never reads or writes user records
    limiter.check(limiter_key(request))

    health = ai_service.status()
    if not health.available:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=health.message)

    try:
        result = await ai_service.parse_inbox(payload.text)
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
