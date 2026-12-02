"""Pydantic schemas for tasks and subtasks."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

TaskCategory = Literal[
    "Work", "Personal", "Education", "Health", "Household", "Financial", "Other"
]
TaskPriority = Literal["Low", "Normal", "High", "Urgent"]
TaskStatus = Literal[
    "Inbox", "To do", "In progress", "Completed", "Postponed", "Archived"
]


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=512)
    description: str | None = None
    category: TaskCategory = "Other"
    priority: TaskPriority = "Normal"
    status: TaskStatus = "To do"
    due_at: datetime | None = None
    estimated_duration_minutes: int | None = Field(default=None, ge=1)
    source_text: str | None = None


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=512)
    description: str | None = None
    category: TaskCategory | None = None
    priority: TaskPriority | None = None
    status: TaskStatus | None = None
    due_at: datetime | None = None
    estimated_duration_minutes: int | None = Field(default=None, ge=1)
    scheduled_start: datetime | None = None
    scheduled_end: datetime | None = None


class TaskRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    title: str
    description: str | None
    category: str
    priority: str
    status: str
    due_at: datetime | None
    estimated_duration_minutes: int | None
    scheduled_start: datetime | None
    scheduled_end: datetime | None
    completed_at: datetime | None
    source_text: str | None
    created_at: datetime
    updated_at: datetime | None


class SubtaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=512)
    description: str | None = None
    position: int = 0
    estimated_duration_minutes: int | None = Field(default=None, ge=1)


class SubtaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=512)
    description: str | None = None
    position: int | None = None
    status: TaskStatus | None = None
    estimated_duration_minutes: int | None = Field(default=None, ge=1)


class SubtaskRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    parent_task_id: int
    title: str
    description: str | None
    position: int
    status: str
    estimated_duration_minutes: int | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime | None
