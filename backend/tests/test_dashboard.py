"""Real-time database-backed dashboard analytics tests across all roles."""

from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.models.enums import TaskStatus
from app.models.user import User


def test_dashboard_analytics_scoped_real_db_metrics(
    client: TestClient,
    admin_user: User,
    pm_user: User,
    other_pm_user: User,
    dev_user: User,
    other_dev_user: User,
    auth_headers,
) -> None:
    admin_h = auth_headers(admin_user)
    pm_h = auth_headers(pm_user)
    other_pm_h = auth_headers(other_pm_user)
    dev1_h = auth_headers(dev_user)
    today = date.today()

    # Project 1 managed by pm_user with dev_user and other_dev_user
    p1 = client.post(
        "/api/v1/projects",
        headers=admin_h,
        json={
            "name": "Analytics Project 1",
            "status": "active",
            "manager_id": str(pm_user.id),
            "developer_ids": [str(dev_user.id), str(other_dev_user.id)],
            "start_date": (today - timedelta(days=10)).isoformat(),
            "end_date": (today + timedelta(days=20)).isoformat(),
        },
    ).json()

    # Project 2 managed by other_pm_user with other_dev_user only
    p2 = client.post(
        "/api/v1/projects",
        headers=admin_h,
        json={
            "name": "Analytics Project 2",
            "status": "planned",
            "manager_id": str(other_pm_user.id),
            "developer_ids": [str(other_dev_user.id)],
            "start_date": (today - timedelta(days=5)).isoformat(),
            "end_date": (today + timedelta(days=25)).isoformat(),
        },
    ).json()

    # P1 Task 1 (dev_user): Completed (past due date -> NOT overdue because Completed)
    t1 = client.post(
        "/api/v1/tasks",
        headers=pm_h,
        json={
            "title": "P1 Completed Task",
            "project_id": p1["id"],
            "assigned_to": str(dev_user.id),
            "priority": "High",
            "start_date": (today - timedelta(days=8)).isoformat(),
            "due_date": (today - timedelta(days=1)).isoformat(),
        },
    ).json()
    client.patch(
        f"/api/v1/tasks/{t1['id']}/status",
        headers=pm_h,
        json={"status": TaskStatus.COMPLETED.value},
    )

    # P1 Task 2 (dev_user): Pending and overdue
    client.post(
        "/api/v1/tasks",
        headers=pm_h,
        json={
            "title": "P1 Overdue Task",
            "project_id": p1["id"],
            "assigned_to": str(dev_user.id),
            "priority": "Critical",
            "start_date": (today - timedelta(days=6)).isoformat(),
            "due_date": (today - timedelta(days=2)).isoformat(),
        },
    )

    # P1 Task 3 (other_dev_user): In Progress, due tomorrow
    t3 = client.post(
        "/api/v1/tasks",
        headers=pm_h,
        json={
            "title": "P1 Upcoming Task",
            "project_id": p1["id"],
            "assigned_to": str(other_dev_user.id),
            "priority": "Medium",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=1)).isoformat(),
        },
    ).json()
    client.patch(
        f"/api/v1/tasks/{t3['id']}/status",
        headers=pm_h,
        json={"status": TaskStatus.IN_PROGRESS.value},
    )

    # P2 Task 4 (other_dev_user): Pending, due in 5 days
    client.post(
        "/api/v1/tasks",
        headers=other_pm_h,
        json={
            "title": "P2 Task",
            "project_id": p2["id"],
            "assigned_to": str(other_dev_user.id),
            "priority": "Low",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=5)).isoformat(),
        },
    )

    # Role guards on dedicated dashboard endpoints
    assert client.get("/api/v1/dashboard/admin", headers=pm_h).status_code == 403
    assert client.get("/api/v1/dashboard/manager", headers=dev1_h).status_code == 403
    assert client.get("/api/v1/dashboard/developer", headers=pm_h).status_code == 403

    # Admin dashboard sees all 2 projects, 4 tasks, 1 completed (25%), 1 overdue
    admin_dash = client.get("/api/v1/dashboard/admin", headers=admin_h).json()
    assert admin_dash["total_projects"] == 2
    assert admin_dash["total_tasks"] == 4
    assert admin_dash["status_counts"]["completed"] == 1
    assert admin_dash["status_counts"]["pending"] == 2
    assert admin_dash["status_counts"]["in_progress"] == 1
    assert admin_dash["overdue_tasks"] == 1
    assert admin_dash["completion_percentage"] == 25.0
    assert len(admin_dash["team_workload"]) == 2

    # PM dashboard sees only P1 (1 project, 3 tasks, 1 completed -> 33.3%)
    pm_dash = client.get("/api/v1/dashboard/manager", headers=pm_h).json()
    assert pm_dash["total_projects"] == 1
    assert pm_dash["total_tasks"] == 3
    assert pm_dash["status_counts"]["completed"] == 1
    assert pm_dash["overdue_tasks"] == 1
    assert pm_dash["completion_percentage"] == 33.3

    # Developer dashboard sees only dev_user's 2 tasks (1 completed, 1 overdue -> 50.0%)
    dev_dash = client.get("/api/v1/dashboard/developer", headers=dev1_h).json()
    assert dev_dash["total_projects"] == 1
    assert dev_dash["total_tasks"] == 2
    assert dev_dash["status_counts"]["completed"] == 1
    assert dev_dash["status_counts"]["pending"] == 1
    assert dev_dash["overdue_tasks"] == 1
    assert dev_dash["completion_percentage"] == 50.0
    assert dev_dash["team_workload"] == []

    # Summary endpoint matches developer's role scope
    summary_res = client.get("/api/v1/dashboard/summary", headers=dev1_h)
    assert summary_res.status_code == 200
    assert summary_res.json()["total_tasks"] == 2
