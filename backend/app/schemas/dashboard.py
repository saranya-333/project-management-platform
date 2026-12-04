"""Dashboard analytics Pydantic v2 schemas."""

from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel

from app.models.enums import ProjectStatus, UserRole
from app.schemas.common import AuthorSummary
from app.schemas.task import TaskResponse


class StatusCountsSchema(BaseModel):
    """Task counts grouped by status."""

    pending: int = 0
    in_progress: int = 0
    in_review: int = 0
    completed: int = 0


class PriorityBreakdownSchema(BaseModel):
    """Task counts grouped by priority."""

    Low: int = 0
    Medium: int = 0
    High: int = 0
    Critical: int = 0


class ProjectProgressItem(BaseModel):
    """Per-project completion metrics."""

    project_id: UUID
    name: str
    status: ProjectStatus
    total_tasks: int
    completed_tasks: int
    overdue_tasks: int
    completion_percentage: float


class TeamWorkloadItem(BaseModel):
    """Per-developer workload breakdown."""

    user_id: UUID
    full_name: str
    assigned_tasks: int
    in_progress_tasks: int
    completed_tasks: int
    overdue_tasks: int


class RecentActivityItem(BaseModel):
    """Recent activity entry enriched with task title for dashboard feeds."""

    id: UUID
    task_id: UUID
    task_title: Optional[str] = None
    user_id: UUID
    user: AuthorSummary
    action_type: str
    field_name: Optional[str] = None
    old_value: Optional[str] = None
    new_value: Optional[str] = None
    created_at: datetime


class DashboardSummaryResponse(BaseModel):
    """Unified role-scoped analytics response returned by all 4 dashboard endpoints."""

    role: UserRole
    total_projects: int
    total_tasks: int
    status_counts: StatusCountsSchema
    overdue_tasks: int
    completion_percentage: float
    priority_breakdown: PriorityBreakdownSchema
    project_progress: List[ProjectProgressItem]
    team_workload: List[TeamWorkloadItem]
    upcoming_tasks: List[TaskResponse]
    recent_activities: List[RecentActivityItem]
