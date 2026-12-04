"""Authentication, RBAC role guards, and object-level IDOR authorization checks."""

from typing import Callable
from uuid import UUID

from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.database import get_db
from app.core.exceptions import AppException
from app.core.security import decode_access_token
from app.models.enums import UserRole
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Authenticate Bearer JWT and return the active User record."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHORIZED",
            message="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(credentials.credentials)
    try:
        user_id = UUID(str(payload["sub"]))
    except (ValueError, KeyError) as exc:
        raise AppException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN",
            message="Invalid authentication token subject.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise AppException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHORIZED",
            message="User account is inactive or does not exist.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_roles(*allowed_roles: UserRole | str) -> Callable[[User], User]:
    """Build a FastAPI dependency enforcing that the caller holds an allowed role."""
    allowed_values = {
        role.value if isinstance(role, UserRole) else str(role)
        for role in allowed_roles
    }

    def _role_dependency(
        current_user: User = Depends(get_current_user),
    ) -> User:
        if current_user.role not in allowed_values:
            raise AppException(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
                message="You do not have permission to perform this action.",
            )
        return current_user

    return _role_dependency


def verify_project_access(
    db: Session,
    project_id: UUID,
    current_user: User,
    *,
    write: bool = False,
) -> Project:
    """Enforce object-level authorization for project reads and writes."""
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

    if current_user.role == UserRole.ADMIN.value:
        return project

    if current_user.role == UserRole.PROJECT_MANAGER.value:
        if project.manager_id != current_user.id:
            raise AppException(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
                message="You do not have permission to access this project.",
            )
        return project

    if write:
        raise AppException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="Developers do not have permission to modify projects.",
        )

    is_member = any(link.user_id == current_user.id for link in project.member_links)
    if not is_member:
        raise AppException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="You do not have permission to access this project.",
        )
    return project


def verify_task_access(
    db: Session,
    task_id: UUID,
    current_user: User,
    *,
    require_manage: bool = False,
) -> Task:
    """Enforce strict IDOR and role-based access control on a task."""
    stmt = (
        select(Task)
        .options(
            joinedload(Task.project),
            joinedload(Task.assignee),
            joinedload(Task.creator),
        )
        .where(Task.id == task_id)
    )
    task = db.scalar(stmt)
    if task is None:
        raise AppException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="Task not found.",
        )

    if current_user.role == UserRole.ADMIN.value:
        return task

    if current_user.role == UserRole.PROJECT_MANAGER.value:
        if task.project.manager_id != current_user.id:
            raise AppException(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
                message="You do not have permission to access this task.",
            )
        return task

    if require_manage:
        raise AppException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="You do not have permission to modify this task.",
        )

    if task.assigned_to != current_user.id:
        raise AppException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="You do not have permission to access this task.",
        )
    return task
