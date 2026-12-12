from datetime import datetime, timezone
from typing import List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.config import get_settings
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.models.user import User
from app.schemas.common import ensure_utc
from app.schemas.meeting import (
    InstantMeetingRequest,
    MeetingCreatedResponse,
    MeetingPermissionsUpdateRequest,
    MeetingPublicResponse,
    ScheduleMeetingRequest,
    UpdateMeetingRequest,
)
from app.utils.meeting_code import (
    format_meeting_code,
    generate_meeting_code,
    is_valid_meeting_code,
    normalize_meeting_code,
)
from app.utils.security import generate_opaque_token, hash_token, verify_token

DEFAULT_USER_EMAIL = "alex.morgan@example.com"
DEFAULT_USER_NAME = "Alex Morgan"


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def get_or_create_default_user(db: Session) -> User:
    """Return the seeded default user, creating it idempotently if missing."""
    user = db.scalar(select(User).where(User.email == DEFAULT_USER_EMAIL))
    if user is not None:
        return user

    user = User(
        name=DEFAULT_USER_NAME,
        email=DEFAULT_USER_EMAIL,
        avatar_url=None,
        created_at=utc_now(),
    )
    db.add(user)
    try:
        db.commit()
        db.refresh(user)
        return user
    except IntegrityError:
        db.rollback()
        existing = db.scalar(select(User).where(User.email == DEFAULT_USER_EMAIL))
        if existing is not None:
            return existing
        raise


def _participant_count_for_meeting(db: Session, meeting: Meeting) -> int:
    if meeting.status == "active":
        count = db.scalar(
            select(func.count(Participant.id)).where(
                Participant.meeting_id == meeting.id,
                Participant.left_at.is_(None),
                Participant.admitted.is_(True),
            )
        )
        return int(count or 0)
    if meeting.status == "completed":
        count = db.scalar(
            select(func.count(Participant.id)).where(
                Participant.meeting_id == meeting.id
            )
        )
        return int(count or 0)
    return 0


def meeting_permissions_dict(meeting: Meeting) -> dict:
    return {
        "waiting_room_enabled": bool(meeting.waiting_room_enabled),
        "is_locked": bool(meeting.is_locked),
        "allow_participant_unmute": bool(meeting.allow_participant_unmute),
        "allow_participant_video": bool(meeting.allow_participant_video),
        "allow_participant_chat": bool(meeting.allow_participant_chat),
        "allow_participant_rename": bool(meeting.allow_participant_rename),
        "allow_participant_share": bool(meeting.allow_participant_share),
    }


def serialize_meeting(db: Session, meeting: Meeting) -> MeetingPublicResponse:
    settings = get_settings()
    host_name = meeting.host.name if meeting.host else DEFAULT_USER_NAME
    return MeetingPublicResponse(
        id=meeting.id,
        meeting_code=meeting.meeting_code,
        formatted_code=format_meeting_code(meeting.meeting_code),
        invite_url=f"{settings.frontend_base_url}/join/{meeting.meeting_code}",
        host_id=meeting.host_id,
        host_name=host_name,
        title=meeting.title,
        description=meeting.description,
        meeting_type=meeting.meeting_type,
        scheduled_at=ensure_utc(meeting.scheduled_at),
        duration_minutes=meeting.duration_minutes,
        timezone=meeting.timezone,
        status=meeting.status,
        host_video_enabled=meeting.host_video_enabled,
        participant_video_enabled=meeting.participant_video_enabled,
        waiting_room_enabled=bool(meeting.waiting_room_enabled),
        is_locked=bool(meeting.is_locked),
        allow_participant_unmute=bool(meeting.allow_participant_unmute),
        allow_participant_video=bool(meeting.allow_participant_video),
        allow_participant_chat=bool(meeting.allow_participant_chat),
        allow_participant_rename=bool(meeting.allow_participant_rename),
        allow_participant_share=bool(meeting.allow_participant_share),
        participant_count=_participant_count_for_meeting(db, meeting),
        created_at=ensure_utc(meeting.created_at),
        started_at=ensure_utc(meeting.started_at),
        ended_at=ensure_utc(meeting.ended_at),
    )


def serialize_created_meeting(
    db: Session, meeting: Meeting, host_token: str
) -> MeetingCreatedResponse:
    base = serialize_meeting(db, meeting)
    return MeetingCreatedResponse(**base.model_dump(), host_token=host_token)


def _generate_unique_meeting_code(db: Session) -> str:
    for _ in range(15):
        candidate = generate_meeting_code()
        exists = db.scalar(
            select(Meeting.id).where(Meeting.meeting_code == candidate)
        )
        if exists is None:
            return candidate
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Unable to allocate a unique meeting code. Please retry.",
    )


def get_meeting_or_404(db: Session, raw_code: str) -> Meeting:
    code = normalize_meeting_code(raw_code)
    if not is_valid_meeting_code(code):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid meeting ID format. Expected 9 to 11 digits.",
        )

    meeting = db.scalar(
        select(Meeting)
        .options(joinedload(Meeting.host))
        .where(Meeting.meeting_code == code)
    )
    if meeting is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Meeting not found.",
        )
    return meeting


def require_host_token(meeting: Meeting, host_token: Optional[str]) -> None:
    if not verify_token(host_token, meeting.host_token_hash):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Host authorization is required for this operation.",
        )


def create_instant_meeting(
    db: Session, payload: InstantMeetingRequest
) -> Tuple[Meeting, str]:
    host = get_or_create_default_user(db)
    host_token = generate_opaque_token()
    now = utc_now()

    for _ in range(5):
        code = _generate_unique_meeting_code(db)
        meeting = Meeting(
            meeting_code=code,
            host_id=host.id,
            title=payload.title or f"{host.name}'s Zoom Meeting",
            description="Instant meeting",
            meeting_type="instant",
            scheduled_at=now,
            duration_minutes=40,
            timezone="UTC",
            status="active",
            host_video_enabled=payload.host_video_enabled,
            participant_video_enabled=payload.participant_video_enabled,
            host_token_hash=hash_token(host_token),
            created_at=now,
            started_at=now,
            ended_at=None,
        )
        db.add(meeting)
        try:
            db.commit()
            db.refresh(meeting)
            meeting.host = host
            return meeting, host_token
        except IntegrityError:
            db.rollback()
        except SQLAlchemyError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Database error while creating instant meeting.",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Duplicate meeting code collision; please retry.",
    )


def create_scheduled_meeting(
    db: Session, payload: ScheduleMeetingRequest
) -> Tuple[Meeting, str]:
    host = get_or_create_default_user(db)
    host_token = generate_opaque_token()
    now = utc_now()

    for _ in range(5):
        code = _generate_unique_meeting_code(db)
        meeting = Meeting(
            meeting_code=code,
            host_id=host.id,
            title=payload.title,
            description=payload.description,
            meeting_type="scheduled",
            scheduled_at=payload.scheduled_at,
            duration_minutes=payload.duration_minutes,
            timezone=payload.timezone,
            status="scheduled",
            host_video_enabled=payload.host_video_enabled,
            participant_video_enabled=payload.participant_video_enabled,
            host_token_hash=hash_token(host_token),
            created_at=now,
            started_at=None,
            ended_at=None,
        )
        db.add(meeting)
        try:
            db.commit()
            db.refresh(meeting)
            meeting.host = host
            return meeting, host_token
        except IntegrityError:
            db.rollback()
        except SQLAlchemyError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Database error while scheduling meeting.",
            ) from exc

    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Duplicate meeting code collision; please retry.",
    )


def list_upcoming_meetings(db: Session) -> List[Meeting]:
    stmt = (
        select(Meeting)
        .options(joinedload(Meeting.host))
        .where(Meeting.status.in_(["scheduled", "active"]))
        .order_by(Meeting.scheduled_at.asc(), Meeting.created_at.asc())
    )
    return list(db.scalars(stmt).all())


def list_recent_meetings(db: Session) -> List[Meeting]:
    stmt = (
        select(Meeting)
        .options(joinedload(Meeting.host))
        .where(Meeting.status == "completed")
        .order_by(Meeting.ended_at.desc(), Meeting.created_at.desc())
    )
    return list(db.scalars(stmt).all())


def start_meeting(
    db: Session, raw_code: str, host_token: Optional[str]
) -> Meeting:
    meeting = get_meeting_or_404(db, raw_code)
    require_host_token(meeting, host_token)

    if meeting.status in ("completed", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot start a {meeting.status} meeting.",
        )

    if meeting.status == "scheduled":
        meeting.status = "active"
        meeting.started_at = utc_now()
        db.commit()
        db.refresh(meeting)

    return meeting


def update_meeting(
    db: Session,
    raw_code: str,
    payload: UpdateMeetingRequest,
    host_token: Optional[str],
) -> Meeting:
    meeting = get_meeting_or_404(db, raw_code)
    require_host_token(meeting, host_token)

    if meeting.status != "scheduled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only scheduled meetings can be updated (current status: {meeting.status}).",
        )

    if payload.title is not None:
        meeting.title = payload.title
    if payload.description is not None:
        meeting.description = payload.description
    if payload.scheduled_at is not None:
        meeting.scheduled_at = payload.scheduled_at
    if payload.duration_minutes is not None:
        meeting.duration_minutes = payload.duration_minutes
    if payload.timezone is not None:
        meeting.timezone = payload.timezone
    if payload.host_video_enabled is not None:
        meeting.host_video_enabled = payload.host_video_enabled
    if payload.participant_video_enabled is not None:
        meeting.participant_video_enabled = payload.participant_video_enabled

    db.commit()
    db.refresh(meeting)
    return meeting


def delete_or_cancel_meeting(
    db: Session, raw_code: str, host_token: Optional[str]
) -> str:
    meeting = get_meeting_or_404(db, raw_code)
    require_host_token(meeting, host_token)

    if meeting.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Completed meetings cannot be cancelled or deleted.",
        )

    now = utc_now()
    if meeting.status == "active":
        # Close active participant sessions and cancel active meeting safely
        active_participants = db.scalars(
            select(Participant).where(
                Participant.meeting_id == meeting.id,
                Participant.left_at.is_(None),
            )
        ).all()
        for p in active_participants:
            p.left_at = now
        meeting.status = "cancelled"
        meeting.ended_at = now
        db.commit()
        return "cancelled"

    # Scheduled or already-cancelled meetings are removed safely (cascades participants)
    db.delete(meeting)
    db.commit()
    return "deleted"


def update_meeting_permissions(
    db: Session,
    raw_code: str,
    payload: MeetingPermissionsUpdateRequest,
    host_token: Optional[str],
) -> Meeting:
    meeting = get_meeting_or_404(db, raw_code)
    require_host_token(meeting, host_token)

    if meeting.status in ("completed", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot modify permissions for a {meeting.status} meeting.",
        )

    if payload.turn_all_off:
        meeting.allow_participant_unmute = False
        meeting.allow_participant_video = False
        meeting.allow_participant_chat = False
        meeting.allow_participant_rename = False
        meeting.allow_participant_share = False

    if payload.waiting_room_enabled is not None:
        meeting.waiting_room_enabled = payload.waiting_room_enabled
    if payload.is_locked is not None:
        meeting.is_locked = payload.is_locked
    if payload.allow_participant_unmute is not None:
        meeting.allow_participant_unmute = payload.allow_participant_unmute
    if payload.allow_participant_video is not None:
        meeting.allow_participant_video = payload.allow_participant_video
    if payload.allow_participant_chat is not None:
        meeting.allow_participant_chat = payload.allow_participant_chat
    if payload.allow_participant_rename is not None:
        meeting.allow_participant_rename = payload.allow_participant_rename
    if payload.allow_participant_share is not None:
        meeting.allow_participant_share = payload.allow_participant_share

    db.commit()
    db.refresh(meeting)
    return meeting
