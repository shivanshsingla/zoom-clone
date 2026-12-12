from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.participant import Participant
from app.schemas.meeting import MeetingPublicResponse
from app.schemas.participant import (
    JoinMeetingRequest,
    JoinMeetingResponse,
    LeaveMeetingResponse,
    ParticipantListResponse,
    ParticipantPublicResponse,
)
from app.services import meeting_service, participant_service
from app.services.lifecycle import auto_end_empty_meeting_for_app
from app.services.ws_manager import ws_manager
from app.utils.meeting_code import normalize_meeting_code
from app.utils.ice import build_ice_servers_for_participant
from app.utils.security import extract_bearer_or_header, hash_token, verify_token

router = APIRouter(prefix="/api/meetings", tags=["Participants"])


@router.get("/{meeting_code}/ice-servers")
def get_ice_servers_endpoint(
    meeting_code: str,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    x_session_token: Optional[str] = Header(default=None, alias="X-Session-Token"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> Dict[str, List[Dict[str, Any]]]:
    """Return configured STUN/TURN ICE servers to an authorized meeting participant or host."""
    meeting = meeting_service.get_meeting_or_404(db, meeting_code)
    session_cred = extract_bearer_or_header(x_session_token, authorization)

    authorized = verify_token(x_host_token, meeting.host_token_hash)
    label = "host"
    if not authorized and session_cred:
        token_hash = hash_token(session_cred)
        participant = db.scalar(
            select(Participant).where(
                Participant.meeting_id == meeting.id,
                Participant.session_token_hash == token_hash,
                Participant.left_at.is_(None),
                Participant.admitted.is_(True),
            )
        )
        if participant is not None:
            authorized = True
            label = f"p{participant.id}"

    if not authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Valid host or participant session is required to fetch ICE servers.",
        )

    return {"ice_servers": build_ice_servers_for_participant(label)}


@router.post(
    "/{meeting_code}/join",
    response_model=JoinMeetingResponse,
    status_code=status.HTTP_201_CREATED,
)
async def join_meeting_endpoint(
    meeting_code: str,
    payload: JoinMeetingRequest,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    db: Session = Depends(get_db),
) -> JoinMeetingResponse:
    """Register a participant in an active meeting and return an opaque session token."""
    participant, session_token, meeting = participant_service.join_meeting(
        db, meeting_code, payload, host_token=x_host_token
    )
    ws_manager.cancel_empty_meeting_termination(meeting.meeting_code)
    return JoinMeetingResponse(
        participant=ParticipantPublicResponse.model_validate(participant),
        session_token=session_token,
        meeting_code=meeting.meeting_code,
        meeting_status=meeting.status,
        admitted=bool(participant.admitted),
    )


@router.get("/{meeting_code}/participants", response_model=ParticipantListResponse)
def list_participants_endpoint(
    meeting_code: str,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    x_session_token: Optional[str] = Header(default=None, alias="X-Session-Token"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> ParticipantListResponse:
    """Return active participants to an authorized host or active participant."""
    session_cred = extract_bearer_or_header(x_session_token, authorization)
    meeting, participants = participant_service.list_active_participants(
        db, meeting_code, host_token=x_host_token, session_token=session_cred
    )
    items = [ParticipantPublicResponse.model_validate(p) for p in participants]
    return ParticipantListResponse(
        meeting_code=meeting.meeting_code,
        items=items,
        total=len(items),
    )


@router.post("/{meeting_code}/leave", response_model=LeaveMeetingResponse)
async def leave_meeting_endpoint(
    request: Request,
    meeting_code: str,
    x_session_token: Optional[str] = Header(default=None, alias="X-Session-Token"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> LeaveMeetingResponse:
    """Record a participant's departure and immediately broadcast departure over WebSocket."""
    session_cred = extract_bearer_or_header(x_session_token, authorization)
    participant = participant_service.leave_meeting(db, meeting_code, session_cred)
    settings = get_settings()
    norm_code = normalize_meeting_code(meeting_code)
    await ws_manager.handle_explicit_leave(
        norm_code,
        participant.id,
        reason="left",
        empty_grace_seconds=settings.ws_empty_meeting_grace_seconds,
        on_empty_timeout=lambda mc: auto_end_empty_meeting_for_app(request.app, mc),
    )
    return LeaveMeetingResponse(
        status="left",
        participant=ParticipantPublicResponse.model_validate(participant),
    )


@router.post("/{meeting_code}/end", response_model=MeetingPublicResponse)
async def end_meeting_endpoint(
    meeting_code: str,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> MeetingPublicResponse:
    """End an active or scheduled meeting, close sessions, and broadcast meeting_ended."""
    token = extract_bearer_or_header(x_host_token, authorization)
    meeting = participant_service.end_meeting(db, meeting_code, token)
    await ws_manager.broadcast_meeting_ended(meeting.meeting_code)
    return meeting_service.serialize_meeting(db, meeting)
