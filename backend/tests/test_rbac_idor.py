"""RBAC and object-level IDOR authorization tests across Admin, PM, and Developer."""

from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.models.enums import TaskStatus
from app.models.user import User


def _seed_project_and_tasks(
    client: TestClient,
    admin_headers: dict[str, str],
    pm_headers: dict[str, str],
    pm_id: str,
    other_pm_id: str,
    dev1_id: str,
    dev2_id: str,
):
    today = date.today()
    proj_a = client.post(
        "/api/v1/projects",
        headers=admin_headers,
        json={
            "name": "Project Alpha",
            "description": "Alpha desc",
            "status": "active",
            "manager_id": pm_id,
            "developer_ids": [dev1_id, dev2_id],
            "start_date": (today - timedelta(days=5)).isoformat(),
            "end_date": (today + timedelta(days=20)).isoformat(),
        },
    ).json()

    proj_b = client.post(
        "/api/v1/projects",
        headers=admin_headers,
        json={
            "name": "Project Beta",
            "description": "Beta desc",
            "status": "active",
            "manager_id": other_pm_id,
            "developer_ids": [dev2_id],
            "start_date": (today - timedelta(days=5)).isoformat(),
            "end_date": (today + timedelta(days=20)).isoformat(),
        },
    ).json()

    task_dev1 = client.post(
        "/api/v1/tasks",
        headers=pm_headers,
        json={
            "title": "Dev1 Task",
            "description": "Assigned to Dev1",
            "project_id": proj_a["id"],
            "assigned_to": dev1_id,
            "priority": "High",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=3)).isoformat(),
        },
    ).json()

    task_dev2 = client.post(
        "/api/v1/tasks",
        headers=pm_headers,
        json={
            "title": "Dev2 Task",
            "description": "Assigned to Dev2",
            "project_id": proj_a["id"],
            "assigned_to": dev2_id,
            "priority": "Medium",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=5)).isoformat(),
        },
    ).json()

    return proj_a, proj_b, task_dev1, task_dev2


def test_developer_cannot_create_projects_or_tasks(
    client: TestClient,
    admin_user: User,
    pm_user: User,
    dev_user: User,
    auth_headers,
) -> None:
    today = date.today()
    dev_headers = auth_headers(dev_user)

    proj_res = client.post(
        "/api/v1/projects",
        headers=dev_headers,
        json={
            "name": "Unauthorized Project",
            "manager_id": str(pm_user.id),
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=10)).isoformat(),
        },
    )
    assert proj_res.status_code == 403

    proj = client.post(
        "/api/v1/projects",
        headers=auth_headers(admin_user),
        json={
            "name": "Valid Project",
            "manager_id": str(pm_user.id),
            "developer_ids": [str(dev_user.id)],
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=10)).isoformat(),
        },
    ).json()

    task_res = client.post(
        "/api/v1/tasks",
        headers=dev_headers,
        json={
            "title": "Unauthorized Task",
            "project_id": proj["id"],
            "assigned_to": str(dev_user.id),
            "priority": "Low",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=2)).isoformat(),
        },
    )
    assert task_res.status_code == 403

    del_proj = client.delete(
        f"/api/v1/projects/{proj['id']}", headers=dev_headers
    )
    assert del_proj.status_code == 403


def test_strict_idor_between_developers_and_managers(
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

    proj_a, proj_b, task_dev1, task_dev2 = _seed_project_and_tasks(
        client,
        admin_h,
        pm_h,
        str(pm_user.id),
        str(other_pm_user.id),
        str(dev_user.id),
        str(other_dev_user.id),
    )

    # Developer 1 cannot access Developer 2's task even in the same project
    assert (
        client.get(f"/api/v1/tasks/{task_dev2['id']}", headers=dev1_h).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/tasks/{task_dev2['id']}/status",
            headers=dev1_h,
            json={"status": "In Progress"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/tasks/{task_dev2['id']}/comments",
            headers=dev1_h,
            json={"content": "Should be blocked"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/tasks/{task_dev2['id']}/activities", headers=dev1_h
        ).status_code
        == 403
    )

    # Developer 1 cannot access Project Beta where they are not a member
    assert (
        client.get(f"/api/v1/projects/{proj_b['id']}", headers=dev1_h).status_code
        == 403
    )

    # Other PM cannot access or modify Project Alpha or its tasks
    assert (
        client.get(
            f"/api/v1/projects/{proj_a['id']}", headers=other_pm_h
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/projects/{proj_a['id']}",
            headers=other_pm_h,
            json={"description": "Hijack"},
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/v1/tasks/{task_dev1['id']}", headers=other_pm_h
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/tasks/{task_dev1['id']}",
            headers=other_pm_h,
            json={"title": "Hijacked"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/v1/tasks/{task_dev1['id']}", headers=other_pm_h
        ).status_code
        == 403
    )


def test_task_status_workflow_permissions(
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
    dev1_h = auth_headers(dev_user)

    _, _, task_dev1, _ = _seed_project_and_tasks(
        client,
        admin_h,
        pm_h,
        str(pm_user.id),
        str(other_pm_user.id),
        str(dev_user.id),
        str(other_dev_user.id),
    )
    task_id = task_dev1["id"]

    # Dev cannot jump directly from Pending to Completed
    direct_complete = client.patch(
        f"/api/v1/tasks/{task_id}/status",
        headers=dev1_h,
        json={"status": TaskStatus.COMPLETED.value},
    )
    assert direct_complete.status_code == 403

    # Dev moves Pending -> In Progress -> In Review
    step1 = client.patch(
        f"/api/v1/tasks/{task_id}/status",
        headers=dev1_h,
        json={"status": TaskStatus.IN_PROGRESS.value},
    )
    assert step1.status_code == 200
    assert step1.json()["status"] == TaskStatus.IN_PROGRESS.value

    step2 = client.patch(
        f"/api/v1/tasks/{task_id}/status",
        headers=dev1_h,
        json={"status": TaskStatus.IN_REVIEW.value},
    )
    assert step2.status_code == 200
    assert step2.json()["status"] == TaskStatus.IN_REVIEW.value

    # Dev still cannot self-approve In Review -> Completed
    dev_approve = client.patch(
        f"/api/v1/tasks/{task_id}/status",
        headers=dev1_h,
        json={"status": TaskStatus.COMPLETED.value},
    )
    assert dev_approve.status_code == 403

    # PM approves In Review -> Completed
    pm_approve = client.patch(
        f"/api/v1/tasks/{task_id}/status",
        headers=pm_h,
        json={"status": TaskStatus.COMPLETED.value},
    )
    assert pm_approve.status_code == 200
    assert pm_approve.json()["status"] == TaskStatus.COMPLETED.value
