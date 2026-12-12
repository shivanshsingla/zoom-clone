from datetime import datetime, timezone
from typing import Any, Optional

from pydantic import BaseModel


def ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    """Attach UTC timezone if SQLite returned a naive datetime."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Optional[Any] = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


class HealthResponse(BaseModel):
    status: str
    database: str
    environment: str
