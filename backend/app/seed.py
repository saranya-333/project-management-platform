"""Idempotent database seed script creating initial Admin and optional demo data."""

import argparse
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.activity_log import ActivityLog
from app.models.comment import Comment
from app.models.enums import (
    ActivityActionType,
    ProjectStatus,
    TaskPriority,
    TaskStatus,
    UserRole,
)
from app.models.project import Project, ProjectMember
from app.models.task import Task
from app.models.user import User


def _get_or_create_user(
    db: Session,
    *,
    full_name: str,
    email: str,
    password: str,
    role: UserRole,
) -> User:
    normalized_email = email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        return existing
    user = User(
        full_name=full_name,
        email=normalized_email,
        password_hash=hash_password(password),
        role=role.value,
        is_active=True,
    )
    db.add(user)
    db.flush()
    return user


def seed_database(db: Session, *, include_demo: bool = False) -> None:
    """Seed initial Admin account idempotently and optional sample project/task data."""
    settings = get_settings()
    admin = _get_or_create_user(
        db,
        full_name=settings.SEED_ADMIN_NAME,
        email=settings.SEED_ADMIN_EMAIL,
        password=settings.SEED_ADMIN_PASSWORD,
        role=UserRole.ADMIN,
    )

    if include_demo:
        pm = _get_or_create_user(
            db,
            full_name="Priya Nair",
            email="pm@appzeon.com",
            password="Password@123",
            role=UserRole.PROJECT_MANAGER,
        )
        dev1 = _get_or_create_user(
            db,
            full_name="Arjun Mehta",
            email="dev1@appzeon.com",
            password="Password@123",
            role=UserRole.DEVELOPER,
        )
        dev2 = _get_or_create_user(
            db,
            full_name="Sneha Kulkarni",
            email="dev2@appzeon.com",
            password="Password@123",
            role=UserRole.DEVELOPER,
        )

        existing_project = db.scalar(
            select(Project).where(Project.name == "Core Platform Revamp")
        )
        if existing_project is None:
            today = date.today()
            project = Project(
                name="Core Platform Revamp",
                description=(
                    "Modernize authentication, RBAC permissions, and real-time "
                    "analytics dashboards."
                ),
                status=ProjectStatus.ACTIVE.value,
                manager_id=pm.id,
                start_date=today - timedelta(days=14),
                end_date=today + timedelta(days=30),
            )
            db.add(project)
            db.flush()

            db.add(ProjectMember(project_id=project.id, user_id=dev1.id))
            db.add(ProjectMember(project_id=project.id, user_id=dev2.id))

            t1 = Task(
                title="Implement JWT Auth & RBAC Middleware",
                description="Add PyJWT verification and strict role guards.",
                project_id=project.id,
                assigned_to=dev1.id,
                created_by=pm.id,
                priority=TaskPriority.CRITICAL.value,
                status=TaskStatus.COMPLETED.value,
                start_date=today - timedelta(days=12),
                due_date=today - timedelta(days=2),
            )
            t2 = Task(
                title="Build Dashboard Analytics Charts",
                description="Wire real-time PostgreSQL aggregations to charts.",
                project_id=project.id,
                assigned_to=dev1.id,
                created_by=pm.id,
                priority=TaskPriority.HIGH.value,
                status=TaskStatus.IN_REVIEW.value,
                start_date=today - timedelta(days=6),
                due_date=today + timedelta(days=4),
            )
            t3 = Task(
                title="Optimize Task Filtering Indexes",
                description="Verify composite index usage for overdue filters.",
                project_id=project.id,
                assigned_to=dev2.id,
                created_by=admin.id,
                priority=TaskPriority.MEDIUM.value,
                status=TaskStatus.IN_PROGRESS.value,
                start_date=today - timedelta(days=8),
                due_date=today - timedelta(days=1),
            )
            db.add_all([t1, t2, t3])
            db.flush()

            db.add_all(
                [
                    ActivityLog(
                        task_id=t1.id,
                        user_id=pm.id,
                        action_type=ActivityActionType.TASK_CREATED.value,
                        field_name="status",
                        new_value=TaskStatus.PENDING.value,
                    ),
                    ActivityLog(
                        task_id=t1.id,
                        user_id=pm.id,
                        action_type=ActivityActionType.STATUS_CHANGED.value,
                        field_name="status",
                        old_value=TaskStatus.IN_REVIEW.value,
                        new_value=TaskStatus.COMPLETED.value,
                    ),
                    ActivityLog(
                        task_id=t2.id,
                        user_id=dev1.id,
                        action_type=ActivityActionType.STATUS_CHANGED.value,
                        field_name="status",
                        old_value=TaskStatus.IN_PROGRESS.value,
                        new_value=TaskStatus.IN_REVIEW.value,
                    ),
                    Comment(
                        task_id=t2.id,
                        user_id=dev1.id,
                        content="Dashboard summary API integration is ready for review.",
                    ),
                ]
            )

    db.commit()


def main() -> None:
    """CLI entrypoint for seeding the database."""
    parser = argparse.ArgumentParser(description="Seed initial database records.")
    parser.add_argument(
        "--demo",
        action="store_true",
        help="Also create sample PM, developers, project, and tasks.",
    )
    args = parser.parse_args()
    settings = get_settings()
    include_demo = args.demo or settings.SEED_DEMO_DATA

    db = SessionLocal()
    try:
        seed_database(db, include_demo=include_demo)
        print("Database seed completed successfully.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
