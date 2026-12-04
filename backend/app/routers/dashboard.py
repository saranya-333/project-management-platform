"""Dashboard analytics endpoints."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.permissions import get_current_user, require_roles
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.dashboard import DashboardSummaryResponse
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["Dashboard Analytics"])


@router.get(
    "/summary",
    response_model=DashboardSummaryResponse,
    status_code=status.HTTP_200_OK,
)
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DashboardSummaryResponse:
    """Return real-time role-scoped analytics for the authenticated user."""
    return dashboard_service.get_dashboard_summary(db, current_user)


@router.get(
    "/admin",
    response_model=DashboardSummaryResponse,
    status_code=status.HTTP_200_OK,
)
def get_admin_dashboard(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
) -> DashboardSummaryResponse:
    """Return organization-wide analytics (Admin only)."""
    return dashboard_service.get_dashboard_summary(db, current_user)


@router.get(
    "/manager",
    response_model=DashboardSummaryResponse,
    status_code=status.HTTP_200_OK,
)
def get_manager_dashboard(
    current_user: User = Depends(require_roles(UserRole.PROJECT_MANAGER)),
    db: Session = Depends(get_db),
) -> DashboardSummaryResponse:
    """Return project-manager-scoped analytics (Project Manager only)."""
    return dashboard_service.get_dashboard_summary(db, current_user)


@router.get(
    "/developer",
    response_model=DashboardSummaryResponse,
    status_code=status.HTTP_200_OK,
)
def get_developer_dashboard(
    current_user: User = Depends(require_roles(UserRole.DEVELOPER)),
    db: Session = Depends(get_db),
) -> DashboardSummaryResponse:
    """Return personal developer analytics (Developer only)."""
    return dashboard_service.get_dashboard_summary(db, current_user)
