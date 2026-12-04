"""Task comments and activity history endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user
from app.models.user import User
from app.schemas.comment import (
    ActivityLogResponse,
    CommentCreateRequest,
    CommentResponse,
)
from app.schemas.common import PaginatedResponse
from app.services import comment_service

router = APIRouter(prefix="/tasks", tags=["Comments & Activities"])


@router.get(
    "/{task_id}/comments",
    response_model=PaginatedResponse[CommentResponse],
    status_code=status.HTTP_200_OK,
)
def list_task_comments(
    task_id: UUID,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[CommentResponse]:
    """List paginated comments for an authorized task."""
    return comment_service.list_comments(
        db, task_id, current_user, page=page, limit=limit
    )


@router.post(
    "/{task_id}/comments",
    response_model=CommentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_task_comment(
    task_id: UUID,
    payload: CommentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CommentResponse:
    """Add a comment to an authorized task and record activity log."""
    return comment_service.create_comment(db, task_id, payload, current_user)


@router.get(
    "/{task_id}/activities",
    response_model=PaginatedResponse[ActivityLogResponse],
    status_code=status.HTTP_200_OK,
)
def list_task_activities(
    task_id: UUID,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> PaginatedResponse[ActivityLogResponse]:
    """List paginated activity logs for an authorized task."""
    return comment_service.list_activities(
        db, task_id, current_user, page=page, limit=limit
    )
