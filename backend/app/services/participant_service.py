from datetime import datetime, timezone
from typing import List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.meeting import Meeting
from app.models.participant import Participant
from app.schemas.participant import JoinMeetingRequest
from app.services.meeting_service import get_meeting_or_404, require_host_token
from app.utils.security import generate_opaque_token, hash_token, verify_token


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def join_meeting(
    db: Session,
    raw_code: str,
    payload: JoinMeetingRequest,
    host_token: Optional[str] = None,
) -> Tuple[Participant, str, Meeting]:
    meeting = get_meeting_or_404(db, raw_code)

    if meeting.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This meeting has already ended.",
        )
    if meeting.status == "cancelled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This meeting has been cancelled.",
        )
    if meeting.status == "scheduled":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This meeting has not started yet. Ask the host to start it first.",
        )

    # Strictly assign role on the server — never trust client-provided role
    is_verified_host = verify_token(host_token, meeting.host_token_hash)

    if meeting.is_locked and not is_verified_host:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This meeting has been locked by the host.",
        )

    assigned_role = "host" if is_verified_host else "participant"
    linked_user_id = meeting.host_id if is_verified_host else None
    is_admitted = bool(is_verified_host or not meeting.waiting_room_enabled)

    session_token = generate_opaque_token()
    participant = Participant(
        meeting_id=meeting.id,
        user_id=linked_user_id,
        display_name=payload.display_name,
        role=assigned_role,
        admitted=is_admitted,
        joined_at=utc_now(),
        left_at=None,
        session_token_hash=hash_token(session_token),
    )
    db.add(participant)
    db.commit()
    db.refresh(participant)
    return participant, session_token, meeting


def list_active_participants(
    db: Session,
    raw_code: str,
    host_token: Optional[str],
    session_token: Optional[str],
) -> Tuple[Meeting, List[Participant]]:
    meeting = get_meeting_or_404(db, raw_code)

    has_host_auth = verify_token(host_token, meeting.host_token_hash)
    has_participant_auth = False
    if session_token:
        token_hash = hash_token(session_token)
        caller = db.scalar(
            select(Participant).where(
                Participant.meeting_id == meeting.id,
                Participant.session_token_hash == token_hash,
                Participant.left_at.is_(None),
                Participant.admitted.is_(True),
            )
        )
        has_participant_auth = caller is not None

    if not (has_host_auth or has_participant_auth):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Valid host or active participant credentials are required.",
        )

    participants = list(
        db.scalars(
            select(Participant)
            .where(
                Participant.meeting_id == meeting.id,
                Participant.left_at.is_(None),
                Participant.admitted.is_(True),
            )
            .order_by(Participant.joined_at.asc())
        ).all()
    )
    return meeting, participants


def leave_meeting(
    db: Session,
    raw_code: str,
    session_token: Optional[str],
) -> Participant:
    meeting = get_meeting_or_404(db, raw_code)
    if not session_token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Valid participant session credential is required to leave.",
        )

    token_hash = hash_token(session_token)
    participant = db.scalar(
        select(Participant).where(
            Participant.meeting_id == meeting.id,
            Participant.session_token_hash == token_hash,
        )
    )
    if participant is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid participant session credential for this meeting.",
        )

    if participant.left_at is None:
        participant.left_at = utc_now()
        db.commit()
        db.refresh(participant)

    return participant


def end_meeting(
    db: Session,
    raw_code: str,
    host_token: Optional[str],
) -> Meeting:
    meeting = get_meeting_or_404(db, raw_code)
    require_host_token(meeting, host_token)

    if meeting.status in ("completed", "cancelled"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Meeting is already {meeting.status}.",
        )

    now = utc_now()
    active_participants = db.scalars(
        select(Participant).where(
            Participant.meeting_id == meeting.id,
            Participant.left_at.is_(None),
        )
    ).all()
    for p in active_participants:
        p.left_at = now

    meeting.status = "completed"
    meeting.ended_at = now
    db.commit()
    db.refresh(meeting)
    return meeting
