"""Project CRUD, member assignment, task CRUD, filtering, sorting, and pagination tests."""

from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.models.enums import UserRole
from app.models.user import User


def test_project_crud_and_member_assignment(
    client: TestClient,
    admin_user: User,
    pm_user: User,
    dev_user: User,
    other_dev_user: User,
    auth_headers,
) -> None:
    admin_h = auth_headers(admin_user)
    pm_h = auth_headers(pm_user)
    today = date.today()

    # Invalid manager role rejected
    bad_mgr = client.post(
        "/api/v1/projects",
        headers=admin_h,
        json={
            "name": "Bad Manager Project",
            "manager_id": str(dev_user.id),
            "developer_ids": [],
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=5)).isoformat(),
        },
    )
    assert bad_mgr.status_code == 422

    # Admin creates project with PM + 1 dev
    created = client.post(
        "/api/v1/projects",
        headers=admin_h,
        json={
            "name": "Billing Service",
            "description": "Invoices & payments",
            "status": "active",
            "manager_id": str(pm_user.id),
            "developer_ids": [str(dev_user.id)],
            "start_date": today.isoformat(),
            "end_date": (today + timedelta(days=30)).isoformat(),
        },
    )
    assert created.status_code == 201
    proj = created.json()
    assert proj["developer_count"] == 1
    assert proj["manager"]["id"] == str(pm_user.id)

    # Assigned PM updates members to include both developers
    updated_members = client.put(
        f"/api/v1/projects/{proj['id']}/members",
        headers=pm_h,
        json={"developer_ids": [str(dev_user.id), str(other_dev_user.id)]},
    )
    assert updated_members.status_code == 200
    assert updated_members.json()["developer_count"] == 2

    # PM cannot reassign manager_id
    pm_reassign = client.patch(
        f"/api/v1/projects/{proj['id']}",
        headers=pm_h,
        json={"manager_id": str(admin_user.id)},
    )
    assert pm_reassign.status_code == 403

    # Admin deletes project
    deleted = client.delete(f"/api/v1/projects/{proj['id']}", headers=admin_h)
    assert deleted.status_code == 200
    assert (
        client.get(f"/api/v1/projects/{proj['id']}", headers=admin_h).status_code
        == 404
    )


def test_task_assignment_validation_search_filter_sort_pagination(
    client: TestClient,
    admin_user: User,
    pm_user: User,
    dev_user: User,
    other_dev_user: User,
    auth_headers,
) -> None:
    admin_h = auth_headers(admin_user)
    pm_h = auth_headers(pm_user)
    today = date.today()

    proj = client.post(
        "/api/v1/projects",
        headers=admin_h,
        json={
            "name": "Search & Filter Project",
            "status": "active",
            "manager_id": str(pm_user.id),
            "developer_ids": [str(dev_user.id)],
            "start_date": (today - timedelta(days=15)).isoformat(),
            "end_date": (today + timedelta(days=30)).isoformat(),
        },
    ).json()

    # Assigning task to a developer NOT in the project must fail
    non_member = client.post(
        "/api/v1/tasks",
        headers=pm_h,
        json={
            "title": "Invalid Member Task",
            "project_id": proj["id"],
            "assigned_to": str(other_dev_user.id),
            "priority": "High",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=2)).isoformat(),
        },
    )
    assert non_member.status_code == 422

    # Create 3 tasks: 1 overdue, 2 upcoming
    t_overdue = client.post(
        "/api/v1/tasks",
        headers=pm_h,
        json={
            "title": "Alpha Overdue Migration",
            "project_id": proj["id"],
            "assigned_to": str(dev_user.id),
            "priority": "Critical",
            "start_date": (today - timedelta(days=10)).isoformat(),
            "due_date": (today - timedelta(days=2)).isoformat(),
        },
    ).json()
    assert t_overdue["is_overdue"] is True

    client.post(
        "/api/v1/tasks",
        headers=pm_h,
        json={
            "title": "Beta API Docs",
            "project_id": proj["id"],
            "assigned_to": str(dev_user.id),
            "priority": "Low",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=5)).isoformat(),
        },
    )
    client.post(
        "/api/v1/tasks",
        headers=pm_h,
        json={
            "title": "Gamma Auth Polish",
            "project_id": proj["id"],
            "assigned_to": str(dev_user.id),
            "priority": "High",
            "start_date": today.isoformat(),
            "due_date": (today + timedelta(days=1)).isoformat(),
        },
    )

    # Search by title
    search_res = client.get(
        "/api/v1/tasks?search=Overdue", headers=auth_headers(dev_user)
    )
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1
    assert search_res.json()["items"][0]["id"] == t_overdue["id"]

    # Filter by overdue=true and priority=Critical
    overdue_res = client.get(
        "/api/v1/tasks?overdue=true&priority=Critical",
        headers=auth_headers(dev_user),
    )
    assert overdue_res.status_code == 200
    assert overdue_res.json()["total"] == 1

    # Sort by due_date desc + pagination (limit=2)
    page1 = client.get(
        "/api/v1/tasks?page=1&limit=2&sort_by=due_date&sort_order=desc",
        headers=pm_h,
    )
    assert page1.status_code == 200
    p1 = page1.json()
    assert p1["total"] == 3
    assert p1["total_pages"] == 2
    assert len(p1["items"]) == 2
    assert p1["items"][0]["title"] == "Beta API Docs"
