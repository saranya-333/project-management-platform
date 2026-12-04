"""Project and ProjectMember business logic."""

from typing import Dict, List, Optional
from uuid import UUID

from fastapi import status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.exceptions import AppException
from app.core.permissions import verify_project_access
from app.models.enums import ProjectStatus, UserRole
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User
from app.schemas.common import PaginatedResponse, UserSummary
from app.schemas.project import (
    ProjectCreateRequest,
    ProjectResponse,
    ProjectUpdateRequest,
)
from app.services.pagination import compute_total_pages


def _validate_project_manager(db: Session, manager_id: UUID) -> User:
    manager = db.get(User, manager_id)
    if manager is None:
        raise AppException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="Assigned project manager was not found.",
        )
    if manager.role != UserRole.PROJECT_MANAGER.value or not manager.is_active:
        raise AppException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_MANAGER",
            message="Selected user must be an active project manager.",
        )
    return manager


def _validate_developers(db: Session, developer_ids: List[UUID]) -> List[UUID]:
    unique_ids = list(dict.fromkeys(developer_ids))
    if not unique_ids:
        return []

    users = db.scalars(select(User).where(User.id.in_(unique_ids))).all()
    if len(users) != len(unique_ids):
        raise AppException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="One or more selected developers were not found.",
        )

    for user in users:
        if user.role != UserRole.DEVELOPER.value or not user.is_active:
            raise AppException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="INVALID_DEVELOPER",
                message=f"User '{user.full_name}' must be an active developer.",
            )
    return unique_ids


def _sync_project_members(
    db: Session, project_id: UUID, developer_ids: List[UUID]
) -> None:
    validated_ids = _validate_developers(db, developer_ids)
    db.execute(delete(ProjectMember).where(ProjectMember.project_id == project_id))
    for dev_id in validated_ids:
        db.add(ProjectMember(project_id=project_id, user_id=dev_id))


def _load_project_with_relations(db: Session, project_id: UUID) -> Project:
    stmt = (
        select(Project)
        .options(
            joinedload(Project.manager),
            selectinload(Project.member_links).joinedload(ProjectMember.user),
        )
        .where(Project.id == project_id)
    )
    project = db.scalar(stmt)
    if project is None:
        raise AppException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="Project not found.",
        )
    return project


def _serialize_project(project: Project, task_count: int) -> ProjectResponse:
    developers = sorted(
        [
            UserSummary.model_validate(link.user)
            for link in project.member_links
            if link.user is not None
        ],
        key=lambda u: u.full_name.lower(),
    )
    return ProjectResponse(
        id=project.id,
        name=project.name,
        description=project.description,
        status=ProjectStatus(project.status),
        manager_id=project.manager_id,
        manager=(
            UserSummary.model_validate(project.manager)
            if project.manager is not None
            else None
        ),
        developers=developers,
        developer_count=len(developers),
        task_count=task_count,
        start_date=project.start_date,
        end_date=project.end_date,
        created_at=project.created_at,
        updated_at=project.updated_at,
    )


def list_projects(
    db: Session,
    current_user: User,
    *,
    page: int = 1,
    limit: int = 10,
    search: str = "",
    status_filter: Optional[ProjectStatus] = None,
    manager_id: Optional[UUID] = None,
) -> PaginatedResponse[ProjectResponse]:
    """List paginated projects scoped by caller role."""
    stmt = select(Project)

    if current_user.role == UserRole.PROJECT_MANAGER.value:
        stmt = stmt.where(Project.manager_id == current_user.id)
    elif current_user.role == UserRole.DEVELOPER.value:
        member_project_ids = select(ProjectMember.project_id).where(
            ProjectMember.user_id == current_user.id
        )
        stmt = stmt.where(Project.id.in_(member_project_ids))

    cleaned_search = search.strip()
    if cleaned_search:
        stmt = stmt.where(Project.name.ilike(f"%{cleaned_search}%"))
    if status_filter is not None:
        stmt = stmt.where(Project.status == status_filter.value)
    if manager_id is not None:
        stmt = stmt.where(Project.manager_id == manager_id)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = (page - 1) * limit

    projects = db.scalars(
        stmt.options(
            joinedload(Project.manager),
            selectinload(Project.member_links).joinedload(ProjectMember.user),
        )
        .order_by(Project.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    task_counts: Dict[UUID, int] = {}
    if projects:
        project_ids = [p.id for p in projects]
        rows = db.execute(
            select(Task.project_id, func.count(Task.id))
            .where(Task.project_id.in_(project_ids))
            .group_by(Task.project_id)
        ).all()
        task_counts = {proj_id: int(count) for proj_id, count in rows}

    items = [
        _serialize_project(p, task_counts.get(p.id, 0))
        for p in projects
    ]
    return PaginatedResponse[ProjectResponse](
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=compute_total_pages(total, limit),
    )


def create_project(db: Session, data: ProjectCreateRequest) -> ProjectResponse:
    """Create a project and assign its manager and initial developers."""
    _validate_project_manager(db, data.manager_id)
    validated_dev_ids = _validate_developers(db, data.developer_ids)

    project = Project(
        name=data.name,
        description=data.description,
        status=data.status.value,
        manager_id=data.manager_id,
        start_date=data.start_date,
        end_date=data.end_date,
    )
    db.add(project)
    db.flush()

    for dev_id in validated_dev_ids:
        db.add(ProjectMember(project_id=project.id, user_id=dev_id))

    db.commit()
    loaded = _load_project_with_relations(db, project.id)
    return _serialize_project(loaded, task_count=0)


def get_project(
    db: Session, project_id: UUID, current_user: User
) -> ProjectResponse:
    """Return project detail after enforcing role and membership checks."""
    project = verify_project_access(db, project_id, current_user, write=False)
    task_count = (
        db.scalar(select(func.count(Task.id)).where(Task.project_id == project.id))
        or 0
    )
    return _serialize_project(project, int(task_count))


def update_project(
    db: Session,
    project_id: UUID,
    data: ProjectUpdateRequest,
    current_user: User,
) -> ProjectResponse:
    """Update project details (Admin or assigned Project Manager)."""
    project = verify_project_access(db, project_id, current_user, write=True)

    if (
        current_user.role == UserRole.PROJECT_MANAGER.value
        and data.manager_id is not None
        and data.manager_id != project.manager_id
    ):
        raise AppException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="Only administrators can reassign project managers.",
        )

    effective_start = data.start_date or project.start_date
    effective_end = data.end_date or project.end_date
    if effective_end < effective_start:
        raise AppException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="VALIDATION_ERROR",
            message="end_date must be greater than or equal to start_date.",
        )

    if data.manager_id is not None and data.manager_id != project.manager_id:
        _validate_project_manager(db, data.manager_id)
        project.manager_id = data.manager_id

    if data.name is not None:
        project.name = data.name
    if data.description is not None:
        project.description = data.description
    if data.status is not None:
        project.status = data.status.value
    if data.start_date is not None:
        project.start_date = data.start_date
    if data.end_date is not None:
        project.end_date = data.end_date

    if data.developer_ids is not None:
        _sync_project_members(db, project.id, data.developer_ids)

    db.add(project)
    db.commit()
    db.expire_all()
    loaded = _load_project_with_relations(db, project.id)
    task_count = (
        db.scalar(select(func.count(Task.id)).where(Task.project_id == project.id))
        or 0
    )
    return _serialize_project(loaded, int(task_count))


def update_project_members(
    db: Session,
    project_id: UUID,
    developer_ids: List[UUID],
    current_user: User,
) -> ProjectResponse:
    """Replace assigned developers on a project (Admin or assigned PM)."""
    project = verify_project_access(db, project_id, current_user, write=True)
    _sync_project_members(db, project.id, developer_ids)
    db.commit()
    db.expire_all()
    loaded = _load_project_with_relations(db, project.id)
    task_count = (
        db.scalar(select(func.count(Task.id)).where(Task.project_id == project.id))
        or 0
    )
    return _serialize_project(loaded, int(task_count))


def delete_project(db: Session, project_id: UUID) -> None:
    """Delete a project and cascade all members, tasks, comments, and logs."""
    project = db.get(Project, project_id)
    if project is None:
        raise AppException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="Project not found.",
        )
    db.delete(project)
    db.commit()
