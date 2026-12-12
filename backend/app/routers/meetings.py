from typing import Optional

from fastapi import APIRouter, Body, Depends, Header, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.meeting import (
    InstantMeetingRequest,
    MeetingCreatedResponse,
    MeetingListResponse,
    MeetingPermissionsUpdateRequest,
    MeetingPublicResponse,
    ScheduleMeetingRequest,
    UpdateMeetingRequest,
)
from app.services import meeting_service
from app.services.ws_manager import ws_manager
from app.utils.meeting_code import normalize_meeting_code
from app.utils.security import extract_bearer_or_header

router = APIRouter(prefix="/api/meetings", tags=["Meetings"])


@router.post(
    "/instant",
    response_model=MeetingCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_instant_meeting_endpoint(
    payload: Optional[InstantMeetingRequest] = Body(default=None),
    db: Session = Depends(get_db),
) -> MeetingCreatedResponse:
    """Create an instant active meeting with a unique 10-digit code and host token."""
    req = payload or InstantMeetingRequest()
    meeting, host_token = meeting_service.create_instant_meeting(db, req)
    return meeting_service.serialize_created_meeting(db, meeting, host_token)


@router.post(
    "/schedule",
    response_model=MeetingCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
def schedule_meeting_endpoint(
    payload: ScheduleMeetingRequest,
    db: Session = Depends(get_db),
) -> MeetingCreatedResponse:
    """Schedule a future meeting and return invitation + host credential details."""
    meeting, host_token = meeting_service.create_scheduled_meeting(db, payload)
    return meeting_service.serialize_created_meeting(db, meeting, host_token)


@router.get("/upcoming", response_model=MeetingListResponse)
def list_upcoming_meetings_endpoint(
    db: Session = Depends(get_db),
) -> MeetingListResponse:
    """List scheduled or active meetings sorted by scheduled time."""
    meetings = meeting_service.list_upcoming_meetings(db)
    items = [meeting_service.serialize_meeting(db, m) for m in meetings]
    return MeetingListResponse(items=items, total=len(items))


@router.get("/recent", response_model=MeetingListResponse)
def list_recent_meetings_endpoint(
    db: Session = Depends(get_db),
) -> MeetingListResponse:
    """List completed meetings sorted by most recent activity."""
    meetings = meeting_service.list_recent_meetings(db)
    items = [meeting_service.serialize_meeting(db, m) for m in meetings]
    return MeetingListResponse(items=items, total=len(items))


@router.get("/{meeting_code}", response_model=MeetingPublicResponse)
def get_meeting_details_endpoint(
    meeting_code: str,
    db: Session = Depends(get_db),
) -> MeetingPublicResponse:
    """Validate meeting existence and return public meeting metadata."""
    meeting = meeting_service.get_meeting_or_404(db, meeting_code)
    return meeting_service.serialize_meeting(db, meeting)


@router.post("/{meeting_code}/start", response_model=MeetingPublicResponse)
def start_meeting_endpoint(
    meeting_code: str,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> MeetingPublicResponse:
    """Start a scheduled meeting (requires valid host credential)."""
    token = extract_bearer_or_header(x_host_token, authorization)
    meeting = meeting_service.start_meeting(db, meeting_code, token)
    return meeting_service.serialize_meeting(db, meeting)


@router.put("/{meeting_code}", response_model=MeetingPublicResponse)
def update_meeting_endpoint(
    meeting_code: str,
    payload: UpdateMeetingRequest,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> MeetingPublicResponse:
    """Update a scheduled meeting's metadata (requires valid host credential)."""
    token = extract_bearer_or_header(x_host_token, authorization)
    meeting = meeting_service.update_meeting(db, meeting_code, payload, token)
    return meeting_service.serialize_meeting(db, meeting)


@router.patch("/{meeting_code}/permissions", response_model=MeetingPublicResponse)
async def update_meeting_permissions_endpoint(
    meeting_code: str,
    payload: MeetingPermissionsUpdateRequest,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> MeetingPublicResponse:
    """Update host meeting controls & participant permissions (host only)."""
    token = extract_bearer_or_header(x_host_token, authorization)
    meeting = meeting_service.update_meeting_permissions(db, meeting_code, payload, token)
    await ws_manager.broadcast_to_room(
        meeting.meeting_code,
        {
            "type": "permissions_updated",
            "permissions": meeting_service.meeting_permissions_dict(meeting),
        },
    )
    return meeting_service.serialize_meeting(db, meeting)


@router.delete("/{meeting_code}")
async def delete_meeting_endpoint(
    meeting_code: str,
    x_host_token: Optional[str] = Header(default=None, alias="X-Host-Token"),
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> dict:
    """Delete a scheduled meeting or cancel an active meeting (host only)."""
    token = extract_bearer_or_header(x_host_token, authorization)
    outcome = meeting_service.delete_or_cancel_meeting(db, meeting_code, token)
    if outcome == "cancelled":
        await ws_manager.broadcast_meeting_ended(normalize_meeting_code(meeting_code))
    return {
        "status": outcome,
        "meeting_code": meeting_code,
        "detail": f"Meeting {outcome} successfully.",
    }
