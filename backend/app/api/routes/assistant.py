"""AI assistant conversation routes."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, ValidationError, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.api.deps import get_current_user, get_db
from backend.app.core.rate_limit import limiter, limiter_key
from backend.app.models.conversation import Conversation
from backend.app.models.message import Message
from backend.app.models.task import Task
from backend.app.models.user import User
from backend.app.schemas.task import TaskRead
from backend.app.services.ai.providers import ProviderResponseError, ProviderUnavailable
from backend.app.services.ai.service import ai_service, get_user_ai_config
from backend.app.services.assistant import (
    ACTION_ADAPTER,
    apply_actions,
    daily_plan,
    recommend_next,
    recovery_plan,
    sanitize_actions,
    task_context,
    weekly_summary,
)

router = APIRouter(prefix="/ai", tags=["assistant"])


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: int | None = None

    @field_validator("message")
    @classmethod
    def _require_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("message must not be empty")
        return cleaned


class ConversationRead(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    title: str
    created_at: datetime
    updated_at: datetime | None


class MessageRead(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    conversation_id: int
    role: str
    content: str
    actions: list[dict] | None
    actions_status: str | None
    created_at: datetime


class ChatResponse(BaseModel):
    conversation: ConversationRead
    user_message: MessageRead
    assistant_message: MessageRead


class ApplyResponse(BaseModel):
    message: MessageRead
    results: list[dict]


class RecommendNextResponse(BaseModel):
    task: TaskRead | None
    reason: str


class DailyPlanResponse(BaseModel):
    date: str
    focus_task: TaskRead | None
    reason: str
    today_tasks: list[TaskRead]
    upcoming_deadlines: list[TaskRead]
    note: str


class RecoveryPlanResponse(BaseModel):
    date: str
    message: str
    overdue_tasks: list[TaskRead]
    fixed_commitments: list[TaskRead]
    flexible_tasks: list[TaskRead]
    recommended_next: TaskRead | None
    reason: str


class WeeklySummaryResponse(BaseModel):
    completed_last_7_days: int
    open_count: int
    postponed_count: int
    by_category: dict[str, int]
    encouragement: str


def _owned_conversation(db: Session, conversation_id: int, user_id: int) -> Conversation:
    conversation = db.get(Conversation, conversation_id)
    if conversation is None or conversation.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    return conversation


@router.get("/conversations", response_model=list[ConversationRead])
async def list_conversations(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[ConversationRead]:
    conversations = db.execute(
        select(Conversation).where(Conversation.user_id == user.id).order_by(Conversation.updated_at.desc().nullslast(), Conversation.id.desc())
    ).scalars().all()
    return [ConversationRead.model_validate(c) for c in conversations]


@router.get("/conversations/{conversation_id}")
async def get_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    conversation = _owned_conversation(db, conversation_id, user.id)
    messages = db.execute(
        select(Message).where(Message.conversation_id == conversation.id).order_by(Message.id)
    ).scalars().all()
    return {
        "conversation": ConversationRead.model_validate(conversation),
        "messages": [MessageRead.model_validate(m) for m in messages],
    }


@router.delete("/conversations/{conversation_id}", status_code=204)
async def delete_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    conversation = _owned_conversation(db, conversation_id, user.id)
    db.delete(conversation)
    db.commit()


@router.post("/chat", response_model=ChatResponse)
async def chat(
    request: Request,
    payload: ChatRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ChatResponse:
    limiter.check(limiter_key(request))

    config = get_user_ai_config(db, user.id)
    health = ai_service.status(config)
    if not health.available:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=health.message)

    if payload.conversation_id is not None:
        conversation = _owned_conversation(db, payload.conversation_id, user.id)
    else:
        conversation = Conversation(user_id=user.id, title="New conversation")
        db.add(conversation)
        db.flush()

    user_message = Message(
        conversation_id=conversation.id,
        user_id=user.id,
        role="user",
        content=payload.message,
    )
    db.add(user_message)
    db.flush()

    history_rows = db.execute(
        select(Message)
        .where(Message.conversation_id == conversation.id, Message.id < user_message.id)
        .order_by(Message.id.desc())
        .limit(20)
    ).scalars().all()
    history = [
        {"role": m.role, "content": m.content}
        for m in reversed(history_rows)
        if m.role in {"user", "assistant"}
    ]

    try:
        result = await ai_service.chat(payload.message, history, task_context(db, user.id), config, getattr(user, "timezone", None))
    except ProviderUnavailable as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except ProviderResponseError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    kept_actions, dropped = sanitize_actions(db, user.id, result.actions)
    reply = result.reply
    if dropped:
        reply += " Some suggested changes were removed because those tasks are no longer available."

    action_payload: list[dict] = []
    for action in kept_actions:
        action_dict = action.model_dump(mode="json")
        if action.type != "create_task":
            task = db.get(Task, action.task_id)
            action_dict["task_title"] = task.title if task is not None else None
        action_payload.append(action_dict)

    assistant_message = Message(
        conversation_id=conversation.id,
        user_id=user.id,
        role="assistant",
        content=reply,
        actions=action_payload or None,
        actions_status="pending" if action_payload else None,
    )
    db.add(assistant_message)

    if conversation.title == "New conversation":
        conversation.title = payload.message[:80]
    conversation.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(conversation)
    db.refresh(user_message)
    db.refresh(assistant_message)

    return ChatResponse(
        conversation=ConversationRead.model_validate(conversation),
        user_message=MessageRead.model_validate(user_message),
        assistant_message=MessageRead.model_validate(assistant_message),
    )


def _pending_message(db: Session, message_id: int, user_id: int) -> Message:
    message = db.get(Message, message_id)
    if message is None or message.user_id != user_id or message.role != "assistant":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found")
    if message.actions_status == "applied":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="These actions were already applied")
    if message.actions_status == "dismissed":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="These actions were dismissed")
    if not message.actions:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This message has no proposed actions")
    return message


@router.post("/messages/{message_id}/apply", response_model=ApplyResponse)
async def apply_message_actions(
    message_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> ApplyResponse:
    message = _pending_message(db, message_id, user.id)
    try:
        actions = [ACTION_ADAPTER.validate_python(raw) for raw in message.actions]
    except ValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Stored actions are invalid") from exc

    results = apply_actions(db, user, actions)
    message.actions_status = "applied"
    message.applied_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(message)
    return ApplyResponse(message=MessageRead.model_validate(message), results=results)


@router.post("/messages/{message_id}/dismiss", response_model=MessageRead)
async def dismiss_message_actions(
    message_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> MessageRead:
    message = _pending_message(db, message_id, user.id)
    message.actions_status = "dismissed"
    db.commit()
    db.refresh(message)
    return MessageRead.model_validate(message)


@router.get("/recommend-next", response_model=RecommendNextResponse)
async def recommend_next_task(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> RecommendNextResponse:
    task, reason = recommend_next(db, user)
    return RecommendNextResponse(task=TaskRead.model_validate(task) if task is not None else None, reason=reason)


@router.get("/daily-plan", response_model=DailyPlanResponse)
async def get_daily_plan(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> DailyPlanResponse:
    plan = daily_plan(db, user)
    return DailyPlanResponse(
        date=plan["date"],
        focus_task=TaskRead.model_validate(plan["focus_task"]) if plan["focus_task"] is not None else None,
        reason=plan["reason"],
        today_tasks=[TaskRead.model_validate(task) for task in plan["today_tasks"]],
        upcoming_deadlines=[TaskRead.model_validate(task) for task in plan["upcoming_deadlines"]],
        note=plan["note"],
    )


@router.get("/recovery-plan", response_model=RecoveryPlanResponse)
async def get_recovery_plan(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> RecoveryPlanResponse:
    plan = recovery_plan(db, user)
    return RecoveryPlanResponse(
        date=plan["date"],
        message=plan["message"],
        overdue_tasks=[TaskRead.model_validate(task) for task in plan["overdue_tasks"]],
        fixed_commitments=[TaskRead.model_validate(task) for task in plan["fixed_commitments"]],
        flexible_tasks=[TaskRead.model_validate(task) for task in plan["flexible_tasks"]],
        recommended_next=TaskRead.model_validate(plan["recommended_next"]) if plan["recommended_next"] is not None else None,
        reason=plan["reason"],
    )


@router.get("/summary", response_model=WeeklySummaryResponse)
async def get_weekly_summary(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> WeeklySummaryResponse:
    summary = weekly_summary(db, user)
    return WeeklySummaryResponse(**summary)
