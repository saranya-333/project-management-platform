"""Task management Pydantic v2 schemas."""

from datetime import date, datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.enums import TaskPriority, TaskStatus
from app.schemas.common import UserSummary


class TaskCreateRequest(BaseModel):
    """Admin/PM task creation payload."""

    title: str = Field(..., min_length=2, max_length=200)
    description: str = Field(default="", max_length=5000)
    project_id: UUID
    assigned_to: UUID
    priority: TaskPriority = TaskPriority.MEDIUM
    start_date: date
    due_date: date

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Task title must be at least 2 characters.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str) -> str:
        return value.strip()

    @model_validator(mode="after")
    def validate_dates(self) -> "TaskCreateRequest":
        if self.due_date < self.start_date:
            raise ValueError("due_date must be greater than or equal to start_date.")
        return self


class TaskUpdateRequest(BaseModel):
    """Admin/PM task update payload."""

    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, max_length=5000)
    assigned_to: Optional[UUID] = None
    priority: Optional[TaskPriority] = None
    status: Optional[TaskStatus] = None
    start_date: Optional[date] = None
    due_date: Optional[date] = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Task title must be at least 2 characters.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: Optional[str]) -> Optional[str]:
        return value.strip() if value is not None else None

    @model_validator(mode="after")
    def validate_dates(self) -> "TaskUpdateRequest":
        if (
            self.start_date is not None
            and self.due_date is not None
            and self.due_date < self.start_date
        ):
            raise ValueError("due_date must be greater than or equal to start_date.")
        return self


class TaskStatusUpdateRequest(BaseModel):
    """Workflow status transition payload."""

    status: TaskStatus


class TaskResponse(BaseModel):
    """Task detail/list response matching the locked API contract."""

    id: UUID
    title: str
    description: str
    project_id: UUID
    project_name: str
    assigned_to: UUID
    assignee: Optional[UserSummary]
    created_by: UUID
    creator: Optional[UserSummary]
    priority: TaskPriority
    status: TaskStatus
    start_date: date
    due_date: date
    is_overdue: bool
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
