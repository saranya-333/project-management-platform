"""Input validation envelope, comments, and transactional activity log tests."""

from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.models.enums import ActivityActionType
from app.models.user import User


def test_input_validation_returns_structured_error_envelope(
    client: TestClient,
    admin_user: User,
    pm_user: User,
    dev_user: User,
    auth_headers,
) -> None:
    today = date.today()

    # Invalid email on register
    bad_email = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Test User",
            "email": "not-an-email",
            "password": "Password@123",
        },
    )
    assert bad_email.status_code == 422
    assert bad_email.json()["error"]["code"] == "VALIDATION_ERROR"
    assert isinstance(bad_email.json()["error"]["details"], list)

    # Project with end_date < start_date
    bad_dates = client.post(
        "/api/v1/projects",
        headers=auth_headers(admin_user),
        json={
            "name": "Invalid Dates",
            "manager_id": str(pm_user.id),
            "start_date": today.isoformat(),
            "end_date": (today - timedelta(days=1)).isoformat(),
        },
    )
    assert bad_dates.status_code == 422
    assert bad_dates.json()["error"]["code"] == "VALIDATION_ERROR"

    # Task with invalid priority enum
    proj = client.post(
        "/api/v1/projects",
        headers=auth_headers(admin_user),
        json={
            "name": "Validation Project",
            "manager_id": str(pm_user.id),
            "developer_ids": [str(dev_user.id)],
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=10)).isoformat(),
        },
    ).json()

    bad_task = client.post(
        "/api/v1/tasks",
        headers=auth_headers(pm_user),
        json={
            "title": "Invalid Priority Task",
            "project_id": proj["id"],
            "assigned_to": str(dev_user.id),
            "priority": "Urgent",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=2)).isoformat(),
        },
    )
    assert bad_task.status_code == 422
    assert bad_task.json()["error"]["code"] == "VALIDATION_ERROR"


def test_activity_logging_and_comments_on_task_lifecycle(
    client: TestClient,
    admin_user: User,
    pm_user: User,
    dev_user: User,
    other_dev_user: User,
    auth_headers,
) -> None:
    admin_h = auth_headers(admin_user)
    pm_h = auth_headers(pm_user)
    dev1_h = auth_headers(dev_user)
    today = date.today()

    proj = client.post(
        "/api/v1/projects",
        headers=admin_h,
        json={
            "name": "Audit Trail Project",
            "manager_id": str(pm_user.id),
            "developer_ids": [str(dev_user.id), str(other_dev_user.id)],
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=15)).isoformat(),
        },
    ).json()

    task = client.post(
        "/api/v1/tasks",
        headers=pm_h,
        json={
            "title": "Tracked Task",
            "description": "Audit every change",
            "project_id": proj["id"],
            "assigned_to": str(dev_user.id),
            "priority": "Medium",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=4)).isoformat(),
        },
    ).json()

    # Developer comments and updates status
    comment_res = client.post(
        f"/api/v1/tasks/{task['id']}/comments",
        headers=dev1_h,
        json={"content": "Starting implementation now."},
    )
    assert comment_res.status_code == 201
    assert comment_res.json()["author"]["id"] == str(dev_user.id)

    client.patch(
        f"/api/v1/tasks/{task['id']}/status",
        headers=dev1_h,
        json={"status": "In Progress"},
    )

    # PM reassigns task to other_dev_user
    client.patch(
        f"/api/v1/tasks/{task['id']}",
        headers=pm_h,
        json={"assigned_to": str(other_dev_user.id)},
    )

    # Verify comments list
    comments = client.get(
        f"/api/v1/tasks/{task['id']}/comments", headers=pm_h
    )
    assert comments.status_code == 200
    assert comments.json()["total"] == 1
    assert comments.json()["items"][0]["content"] == "Starting implementation now."

    # Verify activity log entries
    activities = client.get(
        f"/api/v1/tasks/{task['id']}/activities", headers=pm_h
    )
    assert activities.status_code == 200
    items = activities.json()["items"]
    action_types = {entry["action_type"] for entry in items}
    assert ActivityActionType.TASK_CREATED.value in action_types
    assert ActivityActionType.COMMENT_ADDED.value in action_types
    assert ActivityActionType.STATUS_CHANGED.value in action_types
    assert ActivityActionType.ASSIGNEE_CHANGED.value in action_types

    assignee_log = next(
        e for e in items if e["action_type"] == ActivityActionType.ASSIGNEE_CHANGED.value
    )
    assert assignee_log["user_id"] == str(pm_user.id)
    assert assignee_log["old_value"] == dev_user.full_name
    assert assignee_log["new_value"] == other_dev_user.full_name
