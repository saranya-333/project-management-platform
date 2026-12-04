"""Real-time SQL-aggregated dashboard analytics service."""

from datetime import date
from typing import List
from uuid import UUID

from sqlalchemy import and_, case, func, select
from sqlalchemy.orm import Session, joinedload

from app.models.activity_log import ActivityLog
from app.models.enums import ProjectStatus, TaskPriority, TaskStatus, UserRole
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User
from app.schemas.common import AuthorSummary
from app.schemas.dashboard import (
    DashboardSummaryResponse,
    PriorityBreakdownSchema,
    ProjectProgressItem,
    RecentActivityItem,
    StatusCountsSchema,
    TeamWorkloadItem,
)
from app.services.task_service import serialize_task


def _apply_project_scope(stmt, current_user: User):
    if current_user.role == UserRole.PROJECT_MANAGER.value:
        return stmt.where(Project.manager_id == current_user.id)
    if current_user.role == UserRole.DEVELOPER.value:
        member_projects = select(ProjectMember.project_id).where(
            ProjectMember.user_id == current_user.id
        )
        return stmt.where(Project.id.in_(member_projects))
    return stmt


def _apply_task_scope(stmt, current_user: User):
    if current_user.role == UserRole.PROJECT_MANAGER.value:
        return stmt.join(Task.project).where(Project.manager_id == current_user.id)
    if current_user.role == UserRole.DEVELOPER.value:
        return stmt.where(Task.assigned_to == current_user.id)
    return stmt


def get_dashboard_summary(
    db: Session, current_user: User
) -> DashboardSummaryResponse:
    """Compute real-time role-scoped KPIs, distributions, workload, and feeds."""
    today = date.today()

    # 1. Total projects in scope
    proj_count_stmt = _apply_project_scope(
        select(func.count(Project.id)), current_user
    )
    total_projects = int(db.scalar(proj_count_stmt) or 0)

    # 2. Single-query task KPIs, status counts, overdue count, and priority counts
    overdue_cond = and_(
        Task.status != TaskStatus.COMPLETED.value, Task.due_date < today
    )
    agg_stmt = _apply_task_scope(
        select(
            func.count(Task.id),
            func.coalesce(
                func.sum(case((Task.status == TaskStatus.PENDING.value, 1), else_=0)),
                0,
            ),
            func.coalesce(
                func.sum(
                    case((Task.status == TaskStatus.IN_PROGRESS.value, 1), else_=0)
                ),
                0,
            ),
            func.coalesce(
                func.sum(
                    case((Task.status == TaskStatus.IN_REVIEW.value, 1), else_=0)
                ),
                0,
            ),
            func.coalesce(
                func.sum(
                    case((Task.status == TaskStatus.COMPLETED.value, 1), else_=0)
                ),
                0,
            ),
            func.coalesce(func.sum(case((overdue_cond, 1), else_=0)), 0),
            func.coalesce(
                func.sum(case((Task.priority == TaskPriority.LOW.value, 1), else_=0)),
                0,
            ),
            func.coalesce(
                func.sum(
                    case((Task.priority == TaskPriority.MEDIUM.value, 1), else_=0)
                ),
                0,
            ),
            func.coalesce(
                func.sum(case((Task.priority == TaskPriority.HIGH.value, 1), else_=0)),
                0,
            ),
            func.coalesce(
                func.sum(
                    case((Task.priority == TaskPriority.CRITICAL.value, 1), else_=0)
                ),
                0,
            ),
        ),
        current_user,
    )
    row = db.execute(agg_stmt).one()
    total_tasks = int(row[0] or 0)
    pending = int(row[1] or 0)
    in_progress = int(row[2] or 0)
    in_review = int(row[3] or 0)
    completed = int(row[4] or 0)
    overdue_tasks = int(row[5] or 0)
    low_count = int(row[6] or 0)
    medium_count = int(row[7] or 0)
    high_count = int(row[8] or 0)
    critical_count = int(row[9] or 0)

    completion_percentage = (
        round((completed / total_tasks) * 100.0, 1) if total_tasks > 0 else 0.0
    )

    # 3. Per-project progress breakdown
    if current_user.role == UserRole.DEVELOPER.value:
        join_cond = and_(
            Task.project_id == Project.id, Task.assigned_to == current_user.id
        )
    else:
        join_cond = Task.project_id == Project.id

    proj_progress_stmt = _apply_project_scope(
        select(
            Project.id,
            Project.name,
            Project.status,
            func.count(Task.id),
            func.coalesce(
                func.sum(
                    case((Task.status == TaskStatus.COMPLETED.value, 1), else_=0)
                ),
                0,
            ),
            func.coalesce(func.sum(case((overdue_cond, 1), else_=0)), 0),
        )
        .outerjoin(Task, join_cond)
        .group_by(Project.id, Project.name, Project.status)
        .order_by(Project.created_at.desc()),
        current_user,
    )
    proj_rows = db.execute(proj_progress_stmt).all()
    project_progress: List[ProjectProgressItem] = []
    for p_id, p_name, p_status, p_total, p_completed, p_overdue in proj_rows:
        p_total_int = int(p_total or 0)
        p_comp_int = int(p_completed or 0)
        p_over_int = int(p_overdue or 0)
        p_pct = (
            round((p_comp_int / p_total_int) * 100.0, 1) if p_total_int > 0 else 0.0
        )
        project_progress.append(
            ProjectProgressItem(
                project_id=p_id,
                name=p_name,
                status=ProjectStatus(p_status),
                total_tasks=p_total_int,
                completed_tasks=p_comp_int,
                overdue_tasks=p_over_int,
                completion_percentage=p_pct,
            )
        )

    # 4. Team workload (Admin and PM scopes)
    team_workload: List[TeamWorkloadItem] = []
    if current_user.role in (
        UserRole.ADMIN.value,
        UserRole.PROJECT_MANAGER.value,
    ):
        workload_stmt = (
            select(
                User.id,
                User.full_name,
                func.count(Task.id),
                func.coalesce(
                    func.sum(
                        case(
                            (Task.status == TaskStatus.IN_PROGRESS.value, 1),
                            else_=0,
                        )
                    ),
                    0,
                ),
                func.coalesce(
                    func.sum(
                        case(
                            (Task.status == TaskStatus.COMPLETED.value, 1),
                            else_=0,
                        )
                    ),
                    0,
                ),
                func.coalesce(func.sum(case((overdue_cond, 1), else_=0)), 0),
            )
            .join(Task, Task.assigned_to == User.id)
            .join(Project, Task.project_id == Project.id)
        )
        if current_user.role == UserRole.PROJECT_MANAGER.value:
            workload_stmt = workload_stmt.where(Project.manager_id == current_user.id)

        workload_rows = db.execute(
            workload_stmt.group_by(User.id, User.full_name).order_by(
                func.count(Task.id).desc()
            )
        ).all()

        team_workload = [
            TeamWorkloadItem(
                user_id=u_id,
                full_name=u_name,
                assigned_tasks=int(u_total or 0),
                in_progress_tasks=int(u_prog or 0),
                completed_tasks=int(u_comp or 0),
                overdue_tasks=int(u_over or 0),
            )
            for u_id, u_name, u_total, u_prog, u_comp, u_over in workload_rows
        ]

    # 5. Upcoming / open tasks sorted by earliest due_date
    upcoming_stmt = _apply_task_scope(
        select(Task)
        .options(
            joinedload(Task.project),
            joinedload(Task.assignee),
            joinedload(Task.creator),
        )
        .where(Task.status != TaskStatus.COMPLETED.value)
        .order_by(Task.due_date.asc(), Task.created_at.desc())
        .limit(5),
        current_user,
    )
    upcoming_tasks = [
        serialize_task(t, today=today) for t in db.scalars(upcoming_stmt).all()
    ]

    # 6. Recent activity logs scoped to accessible tasks
    activity_stmt = (
        select(ActivityLog)
        .join(ActivityLog.task)
        .join(Task.project)
        .options(joinedload(ActivityLog.user), joinedload(ActivityLog.task))
    )
    if current_user.role == UserRole.PROJECT_MANAGER.value:
        activity_stmt = activity_stmt.where(Project.manager_id == current_user.id)
    elif current_user.role == UserRole.DEVELOPER.value:
        activity_stmt = activity_stmt.where(Task.assigned_to == current_user.id)

    recent_logs = db.scalars(
        activity_stmt.order_by(
            ActivityLog.created_at.desc(), ActivityLog.id.desc()
        ).limit(10)
    ).all()

    recent_activities = [
        RecentActivityItem(
            id=entry.id,
            task_id=entry.task_id,
            task_title=entry.task.title if entry.task is not None else None,
            user_id=entry.user_id,
            user=AuthorSummary.model_validate(entry.user),
            action_type=entry.action_type,
            field_name=entry.field_name,
            old_value=entry.old_value,
            new_value=entry.new_value,
            created_at=entry.created_at,
        )
        for entry in recent_logs
    ]

    return DashboardSummaryResponse(
        role=UserRole(current_user.role),
        total_projects=total_projects,
        total_tasks=total_tasks,
        status_counts=StatusCountsSchema(
            pending=pending,
            in_progress=in_progress,
            in_review=in_review,
            completed=completed,
        ),
        overdue_tasks=overdue_tasks,
        completion_percentage=completion_percentage,
        priority_breakdown=PriorityBreakdownSchema(
            Low=low_count,
            Medium=medium_count,
            High=high_count,
            Critical=critical_count,
        ),
        project_progress=project_progress,
        team_workload=team_workload,
        upcoming_tasks=upcoming_tasks,
        recent_activities=recent_activities,
    )
