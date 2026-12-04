"""User management business logic."""

from typing import Optional
from uuid import UUID

from fastapi import status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.core.security import hash_password
from app.models.activity_log import ActivityLog
from app.models.comment import Comment
from app.models.enums import UserRole
from app.models.project import Project
from app.models.task import Task
from app.models.user import User
from app.schemas.common import PaginatedResponse
from app.schemas.user import UserCreateRequest, UserResponse, UserUpdateRequest
from app.services.pagination import compute_total_pages


def list_users(
    db: Session,
    current_user: User,
    *,
    page: int = 1,
    limit: int = 10,
    search: str = "",
    role: Optional[UserRole] = None,
    is_active: Optional[bool] = None,
) -> PaginatedResponse[UserResponse]:
    """List paginated users with Admin full access and PM developer-only read access."""
    if current_user.role == UserRole.ADMIN.value:
        pass
    elif current_user.role == UserRole.PROJECT_MANAGER.value:
        if role != UserRole.DEVELOPER:
            raise AppException(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
                message="Project managers may only list users with role=developer.",
            )
    else:
        raise AppException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="You do not have permission to list users.",
        )

    stmt = select(User)
    cleaned_search = search.strip()
    if cleaned_search:
        pattern = f"%{cleaned_search}%"
        stmt = stmt.where(
            or_(User.full_name.ilike(pattern), User.email.ilike(pattern))
        )
    if role is not None:
        stmt = stmt.where(User.role == role.value)
    if is_active is not None:
        stmt = stmt.where(User.is_active == is_active)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = (page - 1) * limit
    users = db.scalars(
        stmt.order_by(User.created_at.desc()).offset(offset).limit(limit)
    ).all()

    return PaginatedResponse[UserResponse](
        items=[UserResponse.model_validate(u) for u in users],
        total=total,
        page=page,
        limit=limit,
        total_pages=compute_total_pages(total, limit),
    )


def create_user(db: Session, data: UserCreateRequest) -> User:
    """Create a user with an explicit role (Admin only)."""
    existing = db.scalar(select(User).where(User.email == data.email))
    if existing is not None:
        raise AppException(
            status_code=status.HTTP_409_CONFLICT,
            code="CONFLICT",
            message="An account with this email already exists.",
        )

    user = User(
        full_name=data.full_name,
        email=data.email,
        password_hash=hash_password(data.password),
        role=data.role.value,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def get_user_by_id(db: Session, user_id: UUID, current_user: User) -> User:
    """Return user detail for Admin or self."""
    if current_user.role != UserRole.ADMIN.value and current_user.id != user_id:
        raise AppException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="You do not have permission to view this user.",
        )

    user = db.get(User, user_id)
    if user is None:
        raise AppException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="User not found.",
        )
    return user


def update_user(
    db: Session, user_id: UUID, data: UserUpdateRequest, current_user: User
) -> User:
    """Update a user's name, role, or active status (Admin only)."""
    user = db.get(User, user_id)
    if user is None:
        raise AppException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="User not found.",
        )

    if user.id == current_user.id:
        if data.is_active is False:
            raise AppException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="SELF_DEACTIVATION_FORBIDDEN",
                message="Administrators cannot deactivate their own account.",
            )
        if data.role is not None and data.role.value != current_user.role:
            raise AppException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="SELF_ROLE_CHANGE_FORBIDDEN",
                message="Administrators cannot change their own role.",
            )

    if data.full_name is not None:
        user.full_name = data.full_name
    if data.role is not None:
        user.role = data.role.value
    if data.is_active is not None:
        user.is_active = data.is_active

    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _user_has_references(db: Session, user_id: UUID) -> bool:
    """Return True if the user is referenced by projects, tasks, comments, or logs."""
    has_project = db.scalar(
        select(Project.id).where(Project.manager_id == user_id).limit(1)
    )
    if has_project is not None:
        return True

    has_task = db.scalar(
        select(Task.id)
        .where(or_(Task.assigned_to == user_id, Task.created_by == user_id))
        .limit(1)
    )
    if has_task is not None:
        return True

    has_comment = db.scalar(
        select(Comment.id).where(Comment.user_id == user_id).limit(1)
    )
    if has_comment is not None:
        return True

    has_activity = db.scalar(
        select(ActivityLog.id).where(ActivityLog.user_id == user_id).limit(1)
    )
    return has_activity is not None


def delete_user(
    db: Session,
    user_id: UUID,
    current_user: User,
    *,
    permanent: bool = False,
) -> str:
    """Soft-deactivate or permanently delete an unreferenced user (Admin only)."""
    user = db.get(User, user_id)
    if user is None:
        raise AppException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="User not found.",
        )

    if user.id == current_user.id:
        raise AppException(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="SELF_DEACTIVATION_FORBIDDEN",
            message="Administrators cannot deactivate or delete their own account.",
        )

    if not permanent:
        user.is_active = False
        db.add(user)
        db.commit()
        return "User deactivated successfully."

    if _user_has_references(db, user_id):
        raise AppException(
            status_code=status.HTTP_409_CONFLICT,
            code="USER_IN_USE",
            message=(
                "Cannot permanently delete this user because they are linked to "
                "existing projects, tasks, comments, or activity logs. "
                "Deactivate the account instead."
            ),
        )

    db.delete(user)
    db.commit()
    return "User deleted permanently."


def deactivate_user(db: Session, user_id: UUID, current_user: User) -> None:
    """Soft-deactivate a user while preserving historical foreign key integrity."""
    delete_user(db, user_id, current_user, permanent=False)
