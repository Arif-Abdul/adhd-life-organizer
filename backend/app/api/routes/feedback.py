"""Feedback API — store tester feedback (Priority 1).

- `POST /api/v1/feedback` appends a row to the `feedback` table. This is the
  app's own-database backend for the swappable frontend `DatabaseTransport`
  (frontend/lib/feedback.ts). The modal is unchanged; it just calls
  `sendFeedback()`. A Google Sheet transport remains an alternative.
  **Anonymous** works (feedback button on every screen incl. Login); `user_id`
  is filled only if a valid token is present, else NULL. Rate-limited.
  **No task contents or account data are sent**; only what's received.
- `GET /api/v1/feedback` returns all feedback. **Admin only.** `is_admin`
  grants *feedback viewing only*; it confers no other privilege. (Nothing is
  exposed to non-admins; feedback isn't per-user.)

(Email notification removed by request — no SMTP. Feedback is read from your
own database, in-app as admin, or via your DB tooling.)
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user, get_db, get_optional_user
from backend.app.core.rate_limit import limiter, limiter_key
from backend.app.models.feedback import Feedback
from backend.app.models.user import User

router = APIRouter(prefix="/feedback", tags=["feedback"])


class FeedbackCreate(BaseModel):
    """Matches frontend FeedbackSubmission (lib/feedback.ts)."""

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    feedback: str = Field(min_length=1, max_length=10000)
    feature: str | None = Field(default=None, max_length=200)
    page: str | None = Field(default=None, max_length=500)
    device: str | None = None
    url: str | None = Field(default=None, max_length=1000)
    # Client sends camelCase `userAgent`; accept snake_case too.
    user_agent: str | None = Field(default=None, alias="userAgent")
    language: str | None = Field(default=None, max_length=35)
    timezone: str | None = Field(default=None, max_length=64)
    screen: str | None = Field(default=None, max_length=32)
    # ISO timestamp from the client.
    timestamp: str | None = Field(default=None, max_length=64)


class FeedbackRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: str
    feature: str | None
    page: str | None
    feedback: str
    device: str | None
    url: str | None
    user_agent: str | None
    language: str | None
    timezone: str | None
    screen: str | None
    client_timestamp: str | None
    user_id: int | None

    @classmethod
    def from_orm(cls, obj: Feedback) -> "FeedbackRead":
        return cls(
            id=obj.id,
            created_at=obj.created_at.isoformat() if hasattr(obj.created_at, "isoformat") else str(obj.created_at),
            feature=obj.feature,
            page=obj.page,
            feedback=obj.feedback,
            device=obj.device,
            url=obj.url,
            user_agent=obj.user_agent,
            language=obj.language,
            timezone=obj.timezone,
            screen=obj.screen,
            client_timestamp=obj.client_timestamp,
            user_id=obj.user_id,
        )


def require_admin(user: User = Depends(get_current_user)) -> User:
    if not getattr(user, "is_admin", False):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin only")
    return user


@router.post("", response_model=FeedbackRead, status_code=status.HTTP_201_CREATED)
@router.post("/", response_model=FeedbackRead, status_code=status.HTTP_201_CREATED, include_in_schema=False)
async def create_feedback(
    request: Request,
    payload: FeedbackCreate,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
) -> FeedbackRead:
    limiter.check(limiter_key(request))

    record = Feedback(
        feature=payload.feature,
        page=payload.page,
        feedback=payload.feedback.strip(),
        device=payload.device,
        url=payload.url,
        user_agent=payload.user_agent,
        language=payload.language,
        timezone=payload.timezone,
        screen=payload.screen,
        client_timestamp=payload.timestamp,
        user_id=user.id if user else None,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return FeedbackRead.from_orm(record)


@router.get("", response_model=list[FeedbackRead])
@router.get("/", response_model=list[FeedbackRead], include_in_schema=False)
async def list_feedback(db: Session = Depends(get_db), admin: User = Depends(require_admin)) -> list[FeedbackRead]:
    rows = db.execute(select(Feedback).order_by(Feedback.created_at.desc(), Feedback.id.desc())).scalars().all()
    return [FeedbackRead.from_orm(r) for r in rows]
