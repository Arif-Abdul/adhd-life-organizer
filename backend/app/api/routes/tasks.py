"""Task and subtask API routes."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.schemas.task import SubtaskCreate, SubtaskRead, SubtaskUpdate, TaskCreate, TaskRead, TaskUpdate
from backend.app.core import security
from backend.app.core.rate_limit import limiter, limiter_key
from backend.app.db.session import SessionLocal
from backend.app.models.subtask import Subtask
from backend.app.models.task import Task
from backend.app.api.deps import get_db, get_current_user
from backend.app.models.user import User

router = APIRouter(prefix="/tasks", tags=["tasks"])


def _get_owned_task(db: Session, task_id: int, user_id: int) -> Task:
    task = db.get(Task, task_id)
    if task is None or task.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return task


def _to_task_read(task: Task) -> TaskRead:
    return TaskRead(
        id=task.id,
        user_id=task.user_id,
        title=task.title,
        description=task.description,
        category=task.category,
        priority=task.priority,
        status=task.status,
        due_at=task.due_at,
        estimated_duration_minutes=task.estimated_duration_minutes,
        scheduled_start=task.scheduled_start,
        scheduled_end=task.scheduled_end,
        completed_at=task.completed_at,
        source_text=task.source_text,
        created_at=task.created_at,
        updated_at=task.updated_at,
    )


@router.get("", response_model=list[TaskRead])
async def list_tasks(
    status: str | None = None,
    category: str | None = None,
    priority: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[TaskRead]:
    query = select(Task).where(Task.user_id == user.id)
    if status is not None:
        query = query.where(Task.status == status)
    if category is not None:
        query = query.where(Task.category == category)
    if priority is not None:
        query = query.where(Task.priority == priority)
    if search is not None and search.strip():
        query = query.where(Task.title.ilike(f"%{search.strip()}%"))
    tasks = db.execute(query.order_by(Task.created_at.desc())).scalars().all()
    return [_to_task_read(t) for t in tasks]


@router.post("", response_model=TaskRead, status_code=201)
async def create_task(
    request: Request,
    payload: TaskCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TaskRead:
    limiter.check(limiter_key(request))

    task = Task(
        user_id=user.id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        priority=payload.priority,
        status=payload.status,
        due_at=payload.due_at,
        estimated_duration_minutes=payload.estimated_duration_minutes,
        source_text=payload.source_text,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _to_task_read(task)


@router.get("/{task_id}", response_model=TaskRead)
async def get_task(task_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> TaskRead:
    task = _get_owned_task(db, task_id, user.id)
    return _to_task_read(task)


@router.patch("/{task_id}", response_model=TaskRead)
async def update_task(
    task_id: int,
    payload: TaskUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> TaskRead:
    limiter.check(limiter_key(request))

    task = _get_owned_task(db, task_id, user.id)
    if payload.title is not None:
        task.title = payload.title
    if payload.description is not None:
        task.description = payload.description
    if payload.category is not None:
        task.category = payload.category
    if payload.priority is not None:
        task.priority = payload.priority
    if payload.status is not None:
        task.status = payload.status
    if payload.due_at is not None:
        task.due_at = payload.due_at
    if payload.estimated_duration_minutes is not None:
        task.estimated_duration_minutes = payload.estimated_duration_minutes
    if payload.scheduled_start is not None:
        task.scheduled_start = payload.scheduled_start
    if payload.scheduled_end is not None:
        task.scheduled_end = payload.scheduled_end
    task.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(task)
    return _to_task_read(task)


@router.delete("/{task_id}")
async def delete_task(task_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    task = _get_owned_task(db, task_id, user.id)
    db.delete(task)
    db.commit()
    return {"detail": "Task deleted"}


@router.post("/{task_id}/complete", response_model=TaskRead)
async def complete_task(task_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> TaskRead:
    task = _get_owned_task(db, task_id, user.id)
    task.status = "Completed"
    task.completed_at = datetime.now(timezone.utc)
    task.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(task)
    return _to_task_read(task)


@router.post("/{task_id}/uncomplete", response_model=TaskRead)
async def uncomplete_task(task_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> TaskRead:
    task = _get_owned_task(db, task_id, user.id)
    task.status = "To do"
    task.completed_at = None
    task.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(task)
    return _to_task_read(task)


@router.get("/{task_id}/subtasks", response_model=list[SubtaskRead])
async def list_subtasks(task_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[SubtaskRead]:
    task = _get_owned_task(db, task_id, user.id)
    subtasks = db.execute(select(Subtask).where(Subtask.parent_task_id == task.id, Subtask.user_id == user.id).order_by(Subtask.position)).scalars().all()
    return [
        SubtaskRead(
            id=s.id,
            user_id=s.user_id,
            parent_task_id=s.parent_task_id,
            title=s.title,
            description=s.description,
            position=s.position,
            status=s.status,
            estimated_duration_minutes=s.estimated_duration_minutes,
            completed_at=s.completed_at,
            created_at=s.created_at,
            updated_at=s.updated_at,
        )
        for s in subtasks
    ]


@router.post("/{task_id}/subtasks", response_model=SubtaskRead, status_code=201)
async def create_subtask(task_id: int, payload: SubtaskCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> SubtaskRead:
    task = _get_owned_task(db, task_id, user.id)
    subtask = Subtask(
        user_id=user.id,
        parent_task_id=task.id,
        title=payload.title,
        description=payload.description,
        position=payload.position,
        estimated_duration_minutes=payload.estimated_duration_minutes,
    )
    db.add(subtask)
    db.commit()
    db.refresh(subtask)
    return SubtaskRead(
        id=subtask.id,
        user_id=subtask.user_id,
        parent_task_id=subtask.parent_task_id,
        title=subtask.title,
        description=subtask.description,
        position=subtask.position,
        status=subtask.status,
        estimated_duration_minutes=subtask.estimated_duration_minutes,
        completed_at=subtask.completed_at,
        created_at=subtask.created_at,
        updated_at=subtask.updated_at,
    )


subtasks_router = APIRouter(prefix="/subtasks", tags=["subtasks"])


@subtasks_router.patch("/{subtask_id}", response_model=SubtaskRead)
async def update_subtask(subtask_id: int, payload: SubtaskUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> SubtaskRead:
    subtask = db.get(Subtask, subtask_id)
    if subtask is None or subtask.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subtask not found")
    if payload.title is not None:
        subtask.title = payload.title
    if payload.description is not None:
        subtask.description = payload.description
    if payload.position is not None:
        subtask.position = payload.position
    if payload.status is not None:
        subtask.status = payload.status
    if payload.estimated_duration_minutes is not None:
        subtask.estimated_duration_minutes = payload.estimated_duration_minutes
    subtask.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(subtask)
    return SubtaskRead(
        id=subtask.id,
        user_id=subtask.user_id,
        parent_task_id=subtask.parent_task_id,
        title=subtask.title,
        description=subtask.description,
        position=subtask.position,
        status=subtask.status,
        estimated_duration_minutes=subtask.estimated_duration_minutes,
        completed_at=subtask.completed_at,
        created_at=subtask.created_at,
        updated_at=subtask.updated_at,
    )


@subtasks_router.delete("/{subtask_id}")
async def delete_subtask(subtask_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    subtask = db.get(Subtask, subtask_id)
    if subtask is None or subtask.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subtask not found")
    db.delete(subtask)
    db.commit()
    return {"detail": "Subtask deleted"}
