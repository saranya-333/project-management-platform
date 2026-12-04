"""Task management endpoints."""

from typing import Literal, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.models.enums import TaskPriority, TaskStatus
from app.models.user import User
from app.routers.query_utils import (
    parse_optional_bool,
    parse_optional_enum,
    parse_optional_uuid,
)
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.task import (
    TaskCreateRequest,
    TaskResponse,
    TaskStatusUpdateRequest,
    TaskUpdateRequest,
)
from app.services import task_service

router = APIRouter(prefix="/tasks", tags=["Tasks"])


@router.get(
    "",
    response_model=PaginatedResponse[TaskResponse],
    status_code=status.HTTP_200_OK,
)
def list_tasks(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    search: str = Query(default=""),
    status_param: Optional[str] = Query(default=None, alias="status"),
    priority: Optional[str] = Query(default=None),
    project_id: Optional[str] = Query(default=None),
    assigned_to: Optional[str] = Query(default=None),
    overdue: Optional[str] = Query(default=None),
    sort_by: Literal[
        "due_date", "created_at", "priority", "status", "title"
    ] = Query(default="due_date"),
    sort_order: Literal["asc", "desc"] = Query(default="asc"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[TaskResponse]:
    """List tasks strictly scoped to the caller's role with filtering and sorting."""
    return task_service.list_tasks(
        db,
        current_user,
        page=page,
        limit=limit,
        search=search,
        status_filter=parse_optional_enum(status_param, TaskStatus, "status"),
        priority_filter=parse_optional_enum(priority, TaskPriority, "priority"),
        project_id=parse_optional_uuid(project_id, "project_id"),
        assigned_to=parse_optional_uuid(assigned_to, "assigned_to"),
        overdue=parse_optional_bool(overdue, "overdue"),
        sort_by=sort_by,
        sort_order=sort_order,
    )


@router.post(
    "",
    response_model=TaskResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_task(
    payload: TaskCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskResponse:
    """Create a task in a project and assign it to a project developer."""
    return task_service.create_task(db, payload, current_user)


@router.get(
    "/{task_id}",
    response_model=TaskResponse,
    status_code=status.HTTP_200_OK,
)
def get_task(
    task_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskResponse:
    """Retrieve a single task (Admin, project PM, or assigned Developer only)."""
    return task_service.get_task(db, task_id, current_user)


@router.patch(
    "/{task_id}",
    response_model=TaskResponse,
    status_code=status.HTTP_200_OK,
)
def update_task(
    task_id: UUID,
    payload: TaskUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskResponse:
    """Update task details or assignment (Admin or project PM)."""
    return task_service.update_task(db, task_id, payload, current_user)


@router.patch(
    "/{task_id}/status",
    response_model=TaskResponse,
    status_code=status.HTTP_200_OK,
)
def update_task_status(
    task_id: UUID,
    payload: TaskStatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TaskResponse:
    """Update task status enforcing role-based workflow transitions."""
    return task_service.update_task_status(
        db, task_id, payload.status, current_user
    )


@router.delete(
    "/{task_id}",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
)
def delete_task(
    task_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Delete a task (Admin or project PM)."""
    task_service.delete_task(db, task_id, current_user)
    return MessageResponse(message="Task deleted successfully.")
