"""Project management endpoints."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user, require_roles
from app.models.enums import ProjectStatus, UserRole
from app.models.user import User
from app.routers.query_utils import parse_optional_enum, parse_optional_uuid
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectMembersUpdateRequest,
    ProjectResponse,
    ProjectUpdateRequest,
)
from app.services import project_service

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.get(
    "",
    response_model=PaginatedResponse[ProjectResponse],
    status_code=status.HTTP_200_OK,
)
def list_projects(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    search: str = Query(default=""),
    status_param: Optional[str] = Query(default=None, alias="status"),
    manager_id: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[ProjectResponse]:
    """List projects scoped to the caller's role."""
    parsed_status = parse_optional_enum(status_param, ProjectStatus, "status")
    parsed_manager_id = parse_optional_uuid(manager_id, "manager_id")
    return project_service.list_projects(
        db,
        current_user,
        page=page,
        limit=limit,
        search=search,
        status_filter=parsed_status,
        manager_id=parsed_manager_id,
    )


@router.post(
    "",
    response_model=ProjectResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_project(
    payload: ProjectCreateRequest,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> ProjectResponse:
    """Create a project and assign its Project Manager and Developers (Admin only)."""
    return project_service.create_project(db, payload)


@router.get(
    "/{project_id}",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK,
)
def get_project(
    project_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectResponse:
    """Retrieve project detail (Admin, assigned PM, or member Developer)."""
    return project_service.get_project(db, project_id, current_user)


@router.patch(
    "/{project_id}",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK,
)
def update_project(
    project_id: UUID,
    payload: ProjectUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectResponse:
    """Update a project (Admin or assigned Project Manager)."""
    return project_service.update_project(db, project_id, payload, current_user)


@router.put(
    "/{project_id}/members",
    response_model=ProjectResponse,
    status_code=status.HTTP_200_OK,
)
def update_project_members(
    project_id: UUID,
    payload: ProjectMembersUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProjectResponse:
    """Replace assigned developers on a project (Admin or assigned PM)."""
    return project_service.update_project_members(
        db, project_id, payload.developer_ids, current_user
    )


@router.delete(
    "/{project_id}",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
)
def delete_project(
    project_id: UUID,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Delete a project (Admin only)."""
    project_service.delete_project(db, project_id)
    return MessageResponse(message="Project deleted successfully.")
