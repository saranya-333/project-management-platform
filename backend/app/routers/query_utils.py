"""Query parameter parsing helpers supporting empty-string optional filters."""

from enum import Enum
from typing import Optional, Type, TypeVar
from uuid import UUID

from fastapi import status

from app.core.exceptions import AppException

E = TypeVar("E", bound=Enum)


def parse_optional_enum(
    value: Optional[str], enum_cls: Type[E], field_name: str
) -> Optional[E]:
    """Parse an optional enum query param, treating blank strings as None."""
    if value is None or value.strip() == "":
        return None
    try:
        return enum_cls(value.strip())
    except ValueError as exc:
        allowed = ", ".join(item.value for item in enum_cls)
        raise AppException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="VALIDATION_ERROR",
            message=f"Invalid {field_name} '{value}'. Allowed values: {allowed}.",
        ) from exc


def parse_optional_uuid(value: Optional[str], field_name: str) -> Optional[UUID]:
    """Parse an optional UUID query param, treating blank strings as None."""
    if value is None or value.strip() == "":
        return None
    try:
        return UUID(value.strip())
    except ValueError as exc:
        raise AppException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="VALIDATION_ERROR",
            message=f"Invalid UUID for '{field_name}'.",
        ) from exc


def parse_optional_bool(value: Optional[str], field_name: str) -> Optional[bool]:
    """Parse an optional boolean query param, treating blank strings as None."""
    if value is None or value.strip() == "":
        return None
    normalized = value.strip().lower()
    if normalized in ("true", "1", "yes"):
        return True
    if normalized in ("false", "0", "no"):
        return False
    raise AppException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        code="VALIDATION_ERROR",
        message=f"Invalid boolean value '{value}' for '{field_name}'.",
    )
