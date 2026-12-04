"""Pytest fixtures and isolated test database configuration."""

import os
from typing import Callable, Dict, Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.database import Base, get_db
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.enums import UserRole
from app.models.user import User


def _build_test_engine():
    test_db_url = os.getenv("TEST_DATABASE_URL")
    if test_db_url:
        return create_engine(test_db_url, pool_pre_ping=True, future=True)

    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    return engine


test_engine = _build_test_engine()
TestingSessionLocal = sessionmaker(
    autocommit=False, autoflush=False, bind=test_engine, future=True
)


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """Provide a clean database schema and session for each test."""
    Base.metadata.drop_all(bind=test_engine)
    Base.metadata.create_all(bind=test_engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=test_engine)


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    """Provide a FastAPI TestClient wired to the isolated test DB session."""

    def _override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def create_user_fixture(db_session: Session) -> Callable[..., User]:
    """Factory fixture to insert users with any role."""

    def _create_user(
        *,
        full_name: str,
        email: str,
        role: UserRole,
        password: str = "Password@123",
        is_active: bool = True,
    ) -> User:
        user = User(
            full_name=full_name,
            email=email.lower(),
            password_hash=hash_password(password),
            role=role.value,
            is_active=is_active,
        )
        db_session.add(user)
        db_session.commit()
        db_session.refresh(user)
        return user

    return _create_user


@pytest.fixture()
def admin_user(create_user_fixture: Callable[..., User]) -> User:
    return create_user_fixture(
        full_name="Admin User",
        email="admin@example.com",
        role=UserRole.ADMIN,
    )


@pytest.fixture()
def pm_user(create_user_fixture: Callable[..., User]) -> User:
    return create_user_fixture(
        full_name="Manager Alpha",
        email="pm.alpha@example.com",
        role=UserRole.PROJECT_MANAGER,
    )


@pytest.fixture()
def other_pm_user(create_user_fixture: Callable[..., User]) -> User:
    return create_user_fixture(
        full_name="Manager Beta",
        email="pm.beta@example.com",
        role=UserRole.PROJECT_MANAGER,
    )


@pytest.fixture()
def dev_user(create_user_fixture: Callable[..., User]) -> User:
    return create_user_fixture(
        full_name="Developer One",
        email="dev1@example.com",
        role=UserRole.DEVELOPER,
    )


@pytest.fixture()
def other_dev_user(create_user_fixture: Callable[..., User]) -> User:
    return create_user_fixture(
        full_name="Developer Two",
        email="dev2@example.com",
        role=UserRole.DEVELOPER,
    )


@pytest.fixture()
def auth_headers() -> Callable[[User], Dict[str, str]]:
    """Build Authorization Bearer headers for a test User."""

    def _headers(user: User) -> Dict[str, str]:
        token = create_access_token(user.id, user.role)
        return {"Authorization": f"Bearer {token}"}

    return _headers
