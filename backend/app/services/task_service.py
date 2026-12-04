"""Task management, RBAC workflow transitions, and transactional activity logging."""

from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import AppException
from app.core.permissions import verify_project_access, verify_task_access
from app.models.activity_log import ActivityLog
from app.models.enums import (
    ActivityActionType,
    TaskPriority,
    TaskStatus,
    UserRole,
)
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User
from app.schemas.common import PaginatedResponse, UserSummary
from app.schemas.task import TaskCreateRequest, TaskResponse, TaskUpdateRequest
from app.services.pagination import compute_total_pages


def serialize_task(task: Task, today: Optional[date] = None) -> TaskResponse:
    """Serialize a Task ORM instance with eager-loaded relations and overdue flag."""
    ref_date = today or date.today()
    is_overdue = (
        task.status != TaskStatus.COMPLETED.value and task.due_date < ref_date
    )
    return TaskResponse(
        id=task.id,
        title=task.title,
        description=task.description,
        project_id=task.project_id,
        project_name=task.project.name if task.project is not None else "",
        assigned_to=task.assigned_to,
        assignee=(
            UserSummary.model_validate(task.assignee)
            if task.assignee is not None
            else None
        ),
        created_by=task.created_by,
        creator=(
            UserSummary.model_validate(task.creator)
            if task.creator is not None
            else None
        ),
        priority=TaskPriority(task.priority),
        status=TaskStatus(task.status),
        start_date=task.start_date,
        due_date=task.due_date,
        is_overdue=is_overdue,
        created_at=task.created_at,
        updated_at=task.updated_at,
    )


def _validate_task_assignee(
    db: Session, project_id: UUID, assignee_id: UUID
) -> User:
    assignee = db.get(User, assignee_id)
    if assignee is None:
        raise AppException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="Assigned user was not found.",
        )
    if assignee.role != UserRole.DEVELOPER.value or not assignee.is_active:
        raise AppException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_ASSIGNEE",
            message="Tasks can only be assigned to active developer accounts.",
        )
    is_member = db.scalar(
        select(ProjectMember).where(
            ProjectMember.project_id == project_id,
            ProjectMember.user_id == assignee_id,
        )
    )
    if is_member is None:
        raise AppException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="INVALID_ASSIGNEE",
            message="Assigned developer must be a member of the project.",
        )
    return assignee


def _validate_status_transition(
    current_status: str, new_status: str, actor_role: str
) -> None:
    if new_status == current_status:
        return

    if actor_role == UserRole.DEVELOPER.value:
        if new_status == TaskStatus.COMPLETED.value:
            raise AppException(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
                message=(
                    "Developers cannot mark tasks as Completed directly. "
                    "Submit the task for review instead."
                ),
            )
        allowed_dev_transitions = {
            (TaskStatus.PENDING.value, TaskStatus.IN_PROGRESS.value),
            (TaskStatus.IN_PROGRESS.value, TaskStatus.IN_REVIEW.value),
        }
        if (current_status, new_status) not in allowed_dev_transitions:
            if current_status in (
                TaskStatus.IN_REVIEW.value,
                TaskStatus.COMPLETED.value,
            ):
                raise AppException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    code="FORBIDDEN",
                    message=(
                        f"Developers cannot change task status from "
                        f"'{current_status}' to '{new_status}'."
                    ),
                )
            raise AppException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                code="INVALID_STATUS_TRANSITION",
                message=(
                    f"Invalid status transition from '{current_status}' "
                    f"to '{new_status}'."
                ),
            )


def _load_task_with_relations(db: Session, task_id: UUID) -> Task:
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
    return task


def list_tasks(
    db: Session,
    current_user: User,
    *,
    page: int = 1,
    limit: int = 10,
    search: str = "",
    status_filter: Optional[TaskStatus] = None,
    priority_filter: Optional[TaskPriority] = None,
    project_id: Optional[UUID] = None,
    assigned_to: Optional[UUID] = None,
    overdue: Optional[bool] = None,
    sort_by: str = "due_date",
    sort_order: str = "asc",
) -> PaginatedResponse[TaskResponse]:
    """List paginated tasks strictly scoped to the caller's role."""
    stmt = select(Task).join(Task.project)

    if current_user.role == UserRole.PROJECT_MANAGER.value:
        stmt = stmt.where(Project.manager_id == current_user.id)
    elif current_user.role == UserRole.DEVELOPER.value:
        stmt = stmt.where(Task.assigned_to == current_user.id)

    cleaned_search = search.strip()
    if cleaned_search:
        stmt = stmt.where(Task.title.ilike(f"%{cleaned_search}%"))
    if status_filter is not None:
        stmt = stmt.where(Task.status == status_filter.value)
    if priority_filter is not None:
        stmt = stmt.where(Task.priority == priority_filter.value)
    if project_id is not None:
        stmt = stmt.where(Task.project_id == project_id)
    if assigned_to is not None:
        stmt = stmt.where(Task.assigned_to == assigned_to)

    today = date.today()
    if overdue is True:
        stmt = stmt.where(
            and_(Task.status != TaskStatus.COMPLETED.value, Task.due_date < today)
        )
    elif overdue is False:
        stmt = stmt.where(
            or_(Task.status == TaskStatus.COMPLETED.value, Task.due_date >= today)
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    offset = (page - 1) * limit

    sort_columns = {
        "due_date": Task.due_date,
        "created_at": Task.created_at,
        "priority": Task.priority,
        "status": Task.status,
        "title": Task.title,
    }
    sort_col = sort_columns.get(sort_by, Task.due_date)
    order_expr = sort_col.desc() if sort_order == "desc" else sort_col.asc()

    tasks = db.scalars(
        stmt.options(
            joinedload(Task.project),
            joinedload(Task.assignee),
            joinedload(Task.creator),
        )
        .order_by(order_expr, Task.created_at.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    return PaginatedResponse[TaskResponse](
        items=[serialize_task(t, today=today) for t in tasks],
        total=total,
        page=page,
        limit=limit,
        total_pages=compute_total_pages(total, limit),
    )


def create_task(
    db: Session, data: TaskCreateRequest, current_user: User
) -> TaskResponse:
    """Create a task in Pending status and record TASK_CREATED activity log."""
    if current_user.role not in (
        UserRole.ADMIN.value,
        UserRole.PROJECT_MANAGER.value,
    ):
        raise AppException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="Only admins or project managers can create tasks.",
        )

    project = verify_project_access(db, data.project_id, current_user, write=True)
    _validate_task_assignee(db, project.id, data.assigned_to)

    task = Task(
        title=data.title,
        description=data.description,
        project_id=project.id,
        assigned_to=data.assigned_to,
        created_by=current_user.id,
        priority=data.priority.value,
        status=TaskStatus.PENDING.value,
        start_date=data.start_date,
        due_date=data.due_date,
    )
    db.add(task)
    db.flush()

    db.add(
        ActivityLog(
            task_id=task.id,
            user_id=current_user.id,
            action_type=ActivityActionType.TASK_CREATED.value,
            field_name="status",
            old_value=None,
            new_value=TaskStatus.PENDING.value,
        )
    )
    db.commit()
    loaded = _load_task_with_relations(db, task.id)
    return serialize_task(loaded)


def get_task(db: Session, task_id: UUID, current_user: User) -> TaskResponse:
    """Fetch a single task after strict IDOR verification."""
    task = verify_task_access(db, task_id, current_user, require_manage=False)
    return serialize_task(task)


def update_task(
    db: Session,
    task_id: UUID,
    data: TaskUpdateRequest,
    current_user: User,
) -> TaskResponse:
    """Update task fields (Admin or project PM) with transactional activity logging."""
    task = verify_task_access(db, task_id, current_user, require_manage=True)

    effective_start = data.start_date or task.start_date
    effective_due = data.due_date or task.due_date
    if effective_due < effective_start:
        raise AppException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="VALIDATION_ERROR",
            message="due_date must be greater than or equal to start_date.",
        )

    logs: list[ActivityLog] = []

    if data.assigned_to is not None and data.assigned_to != task.assigned_to:
        new_assignee = _validate_task_assignee(db, task.project_id, data.assigned_to)
        old_assignee_name = (
            task.assignee.full_name if task.assignee is not None else str(task.assigned_to)
        )
        task.assigned_to = new_assignee.id
        logs.append(
            ActivityLog(
                task_id=task.id,
                user_id=current_user.id,
                action_type=ActivityActionType.ASSIGNEE_CHANGED.value,
                field_name="assigned_to",
                old_value=old_assignee_name,
                new_value=new_assignee.full_name,
            )
        )

    if data.status is not None and data.status.value != task.status:
        _validate_status_transition(
            task.status, data.status.value, current_user.role
        )
        old_status = task.status
        task.status = data.status.value
        logs.append(
            ActivityLog(
                task_id=task.id,
                user_id=current_user.id,
                action_type=ActivityActionType.STATUS_CHANGED.value,
                field_name="status",
                old_value=old_status,
                new_value=task.status,
            )
        )

    if data.title is not None and data.title != task.title:
        logs.append(
            ActivityLog(
                task_id=task.id,
                user_id=current_user.id,
                action_type=ActivityActionType.TASK_UPDATED.value,
                field_name="title",
                old_value=task.title,
                new_value=data.title,
            )
        )
        task.title = data.title

    if data.description is not None and data.description != task.description:
        task.description = data.description
        logs.append(
            ActivityLog(
                task_id=task.id,
                user_id=current_user.id,
                action_type=ActivityActionType.TASK_UPDATED.value,
                field_name="description",
                old_value=None,
                new_value="Description updated",
            )
        )

    if data.priority is not None and data.priority.value != task.priority:
        logs.append(
            ActivityLog(
                task_id=task.id,
                user_id=current_user.id,
                action_type=ActivityActionType.TASK_UPDATED.value,
                field_name="priority",
                old_value=task.priority,
                new_value=data.priority.value,
            )
        )
        task.priority = data.priority.value

    if data.start_date is not None and data.start_date != task.start_date:
        logs.append(
            ActivityLog(
                task_id=task.id,
                user_id=current_user.id,
                action_type=ActivityActionType.TASK_UPDATED.value,
                field_name="start_date",
                old_value=task.start_date.isoformat(),
                new_value=data.start_date.isoformat(),
            )
        )
        task.start_date = data.start_date

    if data.due_date is not None and data.due_date != task.due_date:
        logs.append(
            ActivityLog(
                task_id=task.id,
                user_id=current_user.id,
                action_type=ActivityActionType.TASK_UPDATED.value,
                field_name="due_date",
                old_value=task.due_date.isoformat(),
                new_value=data.due_date.isoformat(),
            )
        )
        task.due_date = data.due_date

    db.add(task)
    for entry in logs:
        db.add(entry)
    db.commit()

    db.expire_all()
    loaded = _load_task_with_relations(db, task.id)
    return serialize_task(loaded)


def update_task_status(
    db: Session,
    task_id: UUID,
    new_status: TaskStatus,
    current_user: User,
) -> TaskResponse:
    """Transition a task's status with role-based state machine enforcement."""
    task = verify_task_access(db, task_id, current_user, require_manage=False)
    _validate_status_transition(
        task.status, new_status.value, current_user.role
    )

    if new_status.value != task.status:
        old_status = task.status
        task.status = new_status.value
        db.add(task)
        db.add(
            ActivityLog(
                task_id=task.id,
                user_id=current_user.id,
                action_type=ActivityActionType.STATUS_CHANGED.value,
                field_name="status",
                old_value=old_status,
                new_value=new_status.value,
            )
        )
        db.commit()
        db.expire_all()

    loaded = _load_task_with_relations(db, task.id)
    return serialize_task(loaded)


def delete_task(db: Session, task_id: UUID, current_user: User) -> None:
    """Delete a task (Admin or project PM only)."""
    task = verify_task_access(db, task_id, current_user, require_manage=True)
    db.delete(task)
    db.commit()
