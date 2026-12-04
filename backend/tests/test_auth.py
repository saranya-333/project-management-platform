"""Authentication, registration privilege escalation, and user management tests."""

from fastapi.testclient import TestClient

from app.models.enums import UserRole
from app.models.user import User


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}


def test_register_developer_and_duplicate_email(client: TestClient) -> None:
    payload = {
        "full_name": "New Developer",
        "email": "NewDev@Example.com",
        "password": "StrongPassword@1",
    }
    res = client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 201
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"]["role"] == UserRole.DEVELOPER.value
    assert body["user"]["email"] == "newdev@example.com"

    dup = client.post("/api/v1/auth/register", json=payload)
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "CONFLICT"


def test_register_prevents_privilege_escalation(client: TestClient) -> None:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Escalation Attempt",
            "email": "hacker@example.com",
            "password": "StrongPassword@1",
            "role": "admin",
        },
    )
    assert res.status_code == 201
    assert res.json()["user"]["role"] == UserRole.DEVELOPER.value


def test_login_and_inactive_user_rejected(
    client: TestClient, dev_user: User, create_user_fixture
) -> None:
    ok = client.post(
        "/api/v1/auth/login",
        json={"email": dev_user.email, "password": "Password@123"},
    )
    assert ok.status_code == 200
    assert ok.json()["user"]["id"] == str(dev_user.id)

    bad_pw = client.post(
        "/api/v1/auth/login",
        json={"email": dev_user.email, "password": "WrongPassword"},
    )
    assert bad_pw.status_code == 401
    assert bad_pw.json()["error"]["code"] == "INVALID_CREDENTIALS"

    inactive = create_user_fixture(
        full_name="Inactive User",
        email="inactive@example.com",
        role=UserRole.DEVELOPER,
        is_active=False,
    )
    inactive_res = client.post(
        "/api/v1/auth/login",
        json={"email": inactive.email, "password": "Password@123"},
    )
    assert inactive_res.status_code == 401
    assert inactive_res.json()["error"]["code"] == "INACTIVE_ACCOUNT"


def test_protected_endpoint_requires_valid_jwt_and_profile_update(
    client: TestClient, dev_user: User, auth_headers
) -> None:
    no_auth = client.get("/api/v1/auth/me")
    assert no_auth.status_code == 401

    bad_auth = client.get(
        "/api/v1/auth/me", headers={"Authorization": "Bearer not-a-jwt"}
    )
    assert bad_auth.status_code == 401

    me = client.get("/api/v1/auth/me", headers=auth_headers(dev_user))
    assert me.status_code == 200
    assert me.json()["email"] == dev_user.email

    wrong_pw = client.patch(
        "/api/v1/auth/me",
        headers=auth_headers(dev_user),
        json={"current_password": "wrong", "new_password": "NewPassword@123"},
    )
    assert wrong_pw.status_code == 400

    updated = client.patch(
        "/api/v1/auth/me",
        headers=auth_headers(dev_user),
        json={
            "full_name": "Developer Updated",
            "current_password": "Password@123",
            "new_password": "NewPassword@123",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["full_name"] == "Developer Updated"

    relogin = client.post(
        "/api/v1/auth/login",
        json={"email": dev_user.email, "password": "NewPassword@123"},
    )
    assert relogin.status_code == 200


def test_admin_user_management_and_self_protection(
    client: TestClient, admin_user: User, pm_user: User, dev_user: User, auth_headers
) -> None:
    created = client.post(
        "/api/v1/users",
        headers=auth_headers(admin_user),
        json={
            "full_name": "Created PM",
            "email": "created.pm@example.com",
            "password": "Password@123",
            "role": "project_manager",
        },
    )
    assert created.status_code == 201
    assert created.json()["role"] == "project_manager"

    pm_devs = client.get(
        "/api/v1/users?role=developer", headers=auth_headers(pm_user)
    )
    assert pm_devs.status_code == 200
    assert pm_devs.json()["total"] >= 1

    pm_all = client.get("/api/v1/users", headers=auth_headers(pm_user))
    assert pm_all.status_code == 403

    dev_users = client.get("/api/v1/users", headers=auth_headers(dev_user))
    assert dev_users.status_code == 403

    self_del = client.delete(
        f"/api/v1/users/{admin_user.id}", headers=auth_headers(admin_user)
    )
    assert self_del.status_code == 400

    # Permanent delete succeeds for an unreferenced user
    created_id = created.json()["id"]
    perm_del = client.delete(
        f"/api/v1/users/{created_id}?permanent=true",
        headers=auth_headers(admin_user),
    )
    assert perm_del.status_code == 200
    assert (
        client.get(
            f"/api/v1/users/{created_id}", headers=auth_headers(admin_user)
        ).status_code
        == 404
    )
