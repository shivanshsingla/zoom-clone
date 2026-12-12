from datetime import datetime, timedelta, timezone
from typing import List, Literal, Optional
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.common import ensure_utc


def _resolve_timezone(tz_label: str) -> timezone:
    """Resolve IANA name or Zoom-style '(GMT+5:30) India' label into a tzinfo."""
    cleaned = (tz_label or "UTC").strip()
    if cleaned.upper() in {"UTC", "GMT"}:
        return timezone.utc

    # Handle Zoom label format like "(GMT+5:30) India" or "(GMT-8:00) Pacific Time"
    if cleaned.startswith("(GMT"):
        end_idx = cleaned.find(")")
        if end_idx != -1:
            offset_str = cleaned[4:end_idx].strip()
            if not offset_str:
                return timezone.utc
            sign = 1 if offset_str[0] == "+" else -1
            parts = offset_str[1:].split(":")
            hours = int(parts[0])
            minutes = int(parts[1]) if len(parts) > 1 else 0
            return timezone(sign * timedelta(hours=hours, minutes=minutes))

    try:
        return ZoneInfo(cleaned)
    except Exception:
        return timezone.utc


def _parse_date_and_time(date_str: str, time_str: str, tz_label: str) -> datetime:
    """Parse YYYY-MM-DD and '14:30' or '2:30 PM' into a UTC datetime."""
    try:
        parsed_date = datetime.strptime(date_str.strip(), "%Y-%m-%d").date()
    except ValueError as exc:
        raise ValueError("Invalid date format. Expected YYYY-MM-DD.") from exc

    raw_time = time_str.strip().upper()
    parsed_time = None
    for fmt in ("%H:%M", "%H:%M:%S", "%I:%M %p", "%I:%M%p"):
        try:
            parsed_time = datetime.strptime(raw_time, fmt).time()
            break
        except ValueError:
            continue
    if parsed_time is None:
        raise ValueError("Invalid time format. Expected HH:MM or h:mm AM/PM.")

    tzinfo = _resolve_timezone(tz_label)
    local_dt = datetime.combine(parsed_date, parsed_time).replace(tzinfo=tzinfo)
    return local_dt.astimezone(timezone.utc)


class InstantMeetingRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=200)
    host_video_enabled: bool = True
    participant_video_enabled: bool = True

    @field_validator("title")
    @classmethod
    def _clean_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        return stripped or None


class ScheduleMeetingRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    scheduled_at: Optional[datetime] = None
    date: Optional[str] = None
    time: Optional[str] = None
    duration_minutes: int = Field(default=40, ge=1, le=480)
    timezone: str = Field(default="UTC", min_length=1, max_length=64)
    host_video_enabled: bool = False
    participant_video_enabled: bool = False

    @field_validator("title")
    @classmethod
    def _validate_title(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Meeting title cannot be empty.")
        return stripped

    @field_validator("description")
    @classmethod
    def _validate_description(cls, v: str) -> str:
        return v.strip()

    @field_validator("timezone")
    @classmethod
    def _validate_timezone(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Timezone cannot be empty.")
        return stripped

    @model_validator(mode="after")
    def _resolve_and_validate_schedule_time(self) -> "ScheduleMeetingRequest":
        if self.scheduled_at is not None:
            dt = ensure_utc(self.scheduled_at)
        elif self.date and self.time:
            dt = _parse_date_and_time(self.date, self.time, self.timezone)
        else:
            raise ValueError(
                "Provide either scheduled_at (ISO datetime) or both date and time."
            )

        now_utc = datetime.now(timezone.utc)
        if dt <= now_utc - timedelta(minutes=1):
            raise ValueError("Scheduled meeting time cannot be in the past.")

        self.scheduled_at = dt
        return self


class UpdateMeetingRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)
    scheduled_at: Optional[datetime] = None
    date: Optional[str] = None
    time: Optional[str] = None
    duration_minutes: Optional[int] = Field(default=None, ge=1, le=480)
    timezone: Optional[str] = Field(default=None, min_length=1, max_length=64)
    host_video_enabled: Optional[bool] = None
    participant_video_enabled: Optional[bool] = None

    @field_validator("title")
    @classmethod
    def _validate_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            raise ValueError("Meeting title cannot be empty.")
        return stripped

    @model_validator(mode="after")
    def _resolve_schedule_time_if_given(self) -> "UpdateMeetingRequest":
        dt: Optional[datetime] = None
        if self.scheduled_at is not None:
            dt = ensure_utc(self.scheduled_at)
        elif self.date or self.time:
            if not (self.date and self.time):
                raise ValueError("Both date and time are required when updating schedule.")
            dt = _parse_date_and_time(self.date, self.time, self.timezone or "UTC")

        if dt is not None:
            if dt <= datetime.now(timezone.utc) - timedelta(minutes=1):
                raise ValueError("Scheduled meeting time cannot be in the past.")
            self.scheduled_at = dt
        return self


class MeetingPermissionsUpdateRequest(BaseModel):
    waiting_room_enabled: Optional[bool] = None
    is_locked: Optional[bool] = None
    allow_participant_unmute: Optional[bool] = None
    allow_participant_video: Optional[bool] = None
    allow_participant_chat: Optional[bool] = None
    allow_participant_rename: Optional[bool] = None
    allow_participant_share: Optional[bool] = None
    turn_all_off: Optional[bool] = None


class MeetingPublicResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    meeting_code: str
    formatted_code: str
    invite_url: str
    host_id: int
    host_name: str
    title: str
    description: str
    meeting_type: Literal["instant", "scheduled"]
    scheduled_at: Optional[datetime] = None
    duration_minutes: int
    timezone: str
    status: Literal["scheduled", "active", "completed", "cancelled"]
    host_video_enabled: bool
    participant_video_enabled: bool
    waiting_room_enabled: bool = False
    is_locked: bool = False
    allow_participant_unmute: bool = True
    allow_participant_video: bool = True
    allow_participant_chat: bool = True
    allow_participant_rename: bool = True
    allow_participant_share: bool = True
    participant_count: int = 0
    created_at: datetime
    started_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None


class MeetingCreatedResponse(MeetingPublicResponse):
    host_token: str


class MeetingListResponse(BaseModel):
    items: List[MeetingPublicResponse]
    total: int
