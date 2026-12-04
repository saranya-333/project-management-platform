"""Shared schema wrappers and compact user summary DTOs."""

from typing import Generic, List, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr

from app.models.enums import UserRole

T = TypeVar("T")


class PaginatedResponse(BaseModel, Generic[T]):
    """Standard paginated response envelope."""

    items: List[T]
    total: int
    page: int
    limit: int
    total_pages: int


class MessageResponse(BaseModel):
    """Simple confirmation message response."""

    message: str


class UserSummary(BaseModel):
    """Compact user representation embedded in projects and tasks."""

    id: UUID
    full_name: str
    email: EmailStr
    role: UserRole
    is_active: bool = True

    model_config = ConfigDict(from_attributes=True)


class AuthorSummary(BaseModel):
    """Compact actor representation embedded in comments and activity logs."""

    id: UUID
    full_name: str
    role: UserRole

    model_config = ConfigDict(from_attributes=True)
