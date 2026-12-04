"""Project management Pydantic v2 schemas."""

from datetime import date, datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.enums import ProjectStatus
from app.schemas.common import UserSummary


class ProjectCreateRequest(BaseModel):
    """Admin-only project creation payload."""

    name: str = Field(..., min_length=2, max_length=150)
    description: str = Field(default="", max_length=5000)
    status: ProjectStatus = ProjectStatus.PLANNED
    manager_id: UUID
    developer_ids: List[UUID] = Field(default_factory=list)
    start_date: date
    end_date: date

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Project name must be at least 2 characters.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str) -> str:
        return value.strip()

    @model_validator(mode="after")
    def validate_dates(self) -> "ProjectCreateRequest":
        if self.end_date < self.start_date:
            raise ValueError("end_date must be greater than or equal to start_date.")
        return self


class ProjectUpdateRequest(BaseModel):
    """Project update payload for Admin or assigned Project Manager."""

    name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    description: Optional[str] = Field(default=None, max_length=5000)
    status: Optional[ProjectStatus] = None
    manager_id: Optional[UUID] = None
    developer_ids: Optional[List[UUID]] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Project name must be at least 2 characters.")
        return cleaned

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: Optional[str]) -> Optional[str]:
        return value.strip() if value is not None else None

    @model_validator(mode="after")
    def validate_dates(self) -> "ProjectUpdateRequest":
        if (
            self.start_date is not None
            and self.end_date is not None
            and self.end_date < self.start_date
        ):
            raise ValueError("end_date must be greater than or equal to start_date.")
        return self


class ProjectMembersUpdateRequest(BaseModel):
    """Replace assigned developers on a project."""

    developer_ids: List[UUID]


class ProjectResponse(BaseModel):
    """Project detail/list response matching the locked API contract."""

    id: UUID
    name: str
    description: str
    status: ProjectStatus
    manager_id: UUID
    manager: Optional[UserSummary]
    developers: List[UserSummary]
    developer_count: int
    task_count: int
    start_date: date
    end_date: date
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
