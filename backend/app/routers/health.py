"""Health check endpoint."""

from fastapi import APIRouter, Depends, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db

router = APIRouter(tags=["Health"])


@router.get("/health", status_code=status.HTTP_200_OK)
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    """Verify API availability and database connectivity."""
    db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}
