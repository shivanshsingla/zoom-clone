from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.common import ensure_utc


class JoinMeetingRequest(BaseModel):
    """Guest or host join payload. Role is always assigned by the server."""

    model_config = ConfigDict(extra="ignore")

    display_name: str = Field(..., min_length=1, max_length=120)

    @field_validator("display_name")
    @classmethod
    def _validate_display_name(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Display name cannot be empty.")
        return stripped


class ParticipantPublicResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_id: int
    user_id: Optional[int] = None
    display_name: str
    role: Literal["host", "participant"]
    admitted: bool = True
    joined_at: datetime
    left_at: Optional[datetime] = None

    @field_validator("joined_at", "left_at", mode="before")
    @classmethod
    def _normalize_dt(cls, v: Optional[datetime]) -> Optional[datetime]:
        return ensure_utc(v)


class JoinMeetingResponse(BaseModel):
    participant: ParticipantPublicResponse
    session_token: str
    meeting_code: str
    meeting_status: str
    admitted: bool = True


class LeaveMeetingResponse(BaseModel):
    status: str
    participant: ParticipantPublicResponse


class ParticipantListResponse(BaseModel):
    meeting_code: str
    items: List[ParticipantPublicResponse]
    total: int
