"""Task comments and activity history business logic."""

from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.permissions import verify_task_access
from app.models.activity_log import ActivityLog
from app.models.comment import Comment
from app.models.enums import ActivityActionType
from app.models.user import User
from app.schemas.comment import (
    ActivityLogResponse,
    CommentCreateRequest,
    CommentResponse,
)
from app.schemas.common import PaginatedResponse
from app.services.pagination import compute_total_pages


def list_comments(
    db: Session,
    task_id: UUID,
    current_user: User,
    *,
    page: int = 1,
    limit: int = 20,
) -> PaginatedResponse[CommentResponse]:
    """List paginated task comments ordered chronologically (ASC)."""
    verify_task_access(db, task_id, current_user, require_manage=False)

    stmt = select(Comment).where(Comment.task_id == task_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = (page - 1) * limit

    comments = db.scalars(
        stmt.options(joinedload(Comment.author))
        .order_by(Comment.created_at.asc(), Comment.id.asc())
        .offset(offset)
        .limit(limit)
    ).all()

    return PaginatedResponse[CommentResponse](
        items=[CommentResponse.model_validate(c) for c in comments],
        total=total,
        page=page,
        limit=limit,
        total_pages=compute_total_pages(total, limit),
    )


def create_comment(
    db: Session,
    task_id: UUID,
    data: CommentCreateRequest,
    current_user: User,
) -> CommentResponse:
    """Create a comment on an accessible task and record COMMENT_ADDED activity."""
    verify_task_access(db, task_id, current_user, require_manage=False)

    comment = Comment(
        task_id=task_id,
        user_id=current_user.id,
        content=data.content,
    )
    db.add(comment)
    db.add(
        ActivityLog(
            task_id=task_id,
            user_id=current_user.id,
            action_type=ActivityActionType.COMMENT_ADDED.value,
            field_name="comment",
            old_value=None,
            new_value=data.content[:200],
        )
    )
    db.commit()

    loaded = db.scalar(
        select(Comment)
        .options(joinedload(Comment.author))
        .where(Comment.id == comment.id)
    )
    return CommentResponse.model_validate(loaded)


def list_activities(
    db: Session,
    task_id: UUID,
    current_user: User,
    *,
    page: int = 1,
    limit: int = 30,
) -> PaginatedResponse[ActivityLogResponse]:
    """List paginated activity logs for an accessible task (newest first)."""
    verify_task_access(db, task_id, current_user, require_manage=False)

    stmt = select(ActivityLog).where(ActivityLog.task_id == task_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = (page - 1) * limit

    logs = db.scalars(
        stmt.options(joinedload(ActivityLog.user))
        .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    return PaginatedResponse[ActivityLogResponse](
        items=[ActivityLogResponse.model_validate(entry) for entry in logs],
        total=total,
        page=page,
        limit=limit,
        total_pages=compute_total_pages(total, limit),
    )
