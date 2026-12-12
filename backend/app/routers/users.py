from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.user import UserResponse
from app.services.meeting_service import get_or_create_default_user

router = APIRouter(prefix="/api/users", tags=["Users"])


@router.get("/me", response_model=UserResponse)
def read_default_user(db: Session = Depends(get_db)) -> UserResponse:
    """Return the default seeded user (no authentication required)."""
    user = get_or_create_default_user(db)
    return UserResponse.model_validate(user)
