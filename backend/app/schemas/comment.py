"""Comment and ActivityLog Pydantic v2 schemas."""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import AuthorSummary


class CommentCreateRequest(BaseModel):
    """Comment creation payload."""

    content: str = Field(..., min_length=1, max_length=5000)

    @field_validator("content")
    @classmethod
    def validate_content(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Comment content cannot be blank.")
        return cleaned


class CommentResponse(BaseModel):
    """Task comment response."""

    id: UUID
    task_id: UUID
    user_id: UUID
    author: AuthorSummary
    content: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ActivityLogResponse(BaseModel):
    """Task activity history entry response."""

    id: UUID
    task_id: UUID
    user_id: UUID
    user: AuthorSummary
    action_type: str
    field_name: Optional[str] = None
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
