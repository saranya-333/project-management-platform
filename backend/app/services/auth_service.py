"""Authentication and self-profile business logic."""

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import AppException
from app.core.security import create_access_token, hash_password, verify_password
from app.models.enums import UserRole
from app.models.user import User
from app.schemas.auth import (
    AuthResponse,
    LoginRequest,
    RegisterRequest,
    UpdateProfileRequest,
)
from app.schemas.user import UserResponse


def register_developer(db: Session, data: RegisterRequest) -> AuthResponse:
    """Register a new active developer account and return an access token.

    Role is always forced to 'developer' regardless of client payload to prevent
    privilege escalation.
    """
    existing = db.scalar(select(User).where(User.email == data.email))
    if existing is not None:
        raise AppException(
            status_code=status.HTTP_409_CONFLICT,
            code="CONFLICT",
            message="An account with this email already exists.",
        )

    user = User(
        full_name=data.full_name,
        email=data.email,
        password_hash=hash_password(data.password),
        role=UserRole.DEVELOPER.value,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role)
    return AuthResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


def login_user(db: Session, data: LoginRequest) -> AuthResponse:
    """Authenticate an existing active user with email and password."""
    user = db.scalar(select(User).where(User.email == data.email))
    if user is None or not verify_password(data.password, user.password_hash):
        raise AppException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_CREDENTIALS",
            message="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise AppException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INACTIVE_ACCOUNT",
            message="Your account has been deactivated. Please contact an administrator.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(user.id, user.role)
    return AuthResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse.model_validate(user),
    )


def update_own_profile(
    db: Session, current_user: User, data: UpdateProfileRequest
) -> User:
    """Update the authenticated user's full name and/or password."""
    if data.full_name is not None:
        current_user.full_name = data.full_name

    if data.new_password is not None:
        if not data.current_password or not verify_password(
            data.current_password, current_user.password_hash
        ):
            raise AppException(
                status_code=status.HTTP_400_BAD_REQUEST,
                code="INVALID_PASSWORD",
                message="Current password is incorrect.",
            )
        current_user.password_hash = hash_password(data.new_password)

    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return current_user
