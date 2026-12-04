"""User management endpoints."""

from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user, require_roles
from app.models.enums import UserRole
from app.models.user import User
from app.routers.query_utils import parse_optional_bool, parse_optional_enum
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.user import UserCreateRequest, UserResponse, UserUpdateRequest
from app.services import user_service

router = APIRouter(prefix="/users", tags=["Users"])


@router.get(
    "",
    response_model=PaginatedResponse[UserResponse],
    status_code=status.HTTP_200_OK,
)
def list_users(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    search: str = Query(default=""),
    role: Optional[str] = Query(default=None),
    is_active: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[UserResponse]:
    """List users (Admin full access; PM allowed for role=developer)."""
    parsed_role = parse_optional_enum(role, UserRole, "role")
    parsed_active = parse_optional_bool(is_active, "is_active")
    return user_service.list_users(
        db,
        current_user,
        page=page,
        limit=limit,
        search=search,
        role=parsed_role,
        is_active=parsed_active,
    )


@router.post(
    "",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_user(
    payload: UserCreateRequest,
    _: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Create a user with any role (Admin only)."""
    created = user_service.create_user(db, payload)
    return UserResponse.model_validate(created)


@router.get(
    "/{user_id}",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
)
def get_user(
    user_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Retrieve a user's details (Admin or the user themselves)."""
    user = user_service.get_user_by_id(db, user_id, current_user)
    return UserResponse.model_validate(user)


@router.patch(
    "/{user_id}",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
)
def update_user(
    user_id: UUID,
    payload: UserUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> UserResponse:
    """Update a user's name, role, or active status (Admin only)."""
    updated = user_service.update_user(db, user_id, payload, current_user)
    return UserResponse.model_validate(updated)


@router.delete(
    "/{user_id}",
    response_model=MessageResponse,
    status_code=status.HTTP_200_OK,
)
def delete_user(
    user_id: UUID,
    permanent: bool = Query(
        default=False,
        description="If true, permanently delete an unreferenced user; otherwise soft-deactivate.",
    ),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> MessageResponse:
    """Soft-deactivate or permanently delete a user account (Admin only)."""
    message = user_service.delete_user(
        db, user_id, current_user, permanent=permanent
    )
    return MessageResponse(message=message)
