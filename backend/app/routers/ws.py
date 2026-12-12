import asyncio
from contextlib import contextmanager
from datetime import datetime, timezone
import json
from typing import Any, Dict, Generator, Optional
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.services.ws_manager import ActiveConnection, ws_manager
from app.utils.ice import build_ice_servers_for_participant
from app.utils.meeting_code import is_valid_meeting_code, normalize_meeting_code
from app.utils.security import hash_token

router = APIRouter(tags=["WebSocket Signaling"])


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


@contextmanager
def _scoped_db(websocket: WebSocket) -> Generator[Session, None, None]:
    provider = websocket.app.dependency_overrides.get(get_db, get_db)
    gen = provider()
    db = next(gen)
    try:
        yield db
    finally:
        try:
            next(gen)
        except StopIteration:
            pass


def _mark_participant_left_in_db(
    websocket: WebSocket, meeting_code: str, participant_id: int
) -> None:
    try:
        with _scoped_db(websocket) as db:
            meeting = db.scalar(
                select(Meeting).where(Meeting.meeting_code == meeting_code)
            )
            if meeting is None:
                return
            participant = db.scalar(
                select(Participant).where(
                    Participant.id == participant_id,
                    Participant.meeting_id == meeting.id,
                )
            )
            if participant is not None and participant.left_at is None:
                participant.left_at = utc_now()
                db.commit()
    except Exception:
        pass


async def _send_error(
    websocket: WebSocket, code: str, message: str
) -> None:
    try:
        await websocket.send_json(
            {"type": "error", "code": code, "message": message}
        )
    except Exception:
        pass


@router.websocket("/ws/meetings/{meeting_code}")
async def meeting_websocket(websocket: WebSocket, meeting_code: str) -> None:
    settings = get_settings()

    # Validate Origin header when provided by a browser
    origin = websocket.headers.get("origin")
    if origin and "*" not in settings.cors_origins and origin not in settings.cors_origins:
        await websocket.close(code=1008, reason="Origin not allowed")
        return

    code = normalize_meeting_code(meeting_code)
    if not is_valid_meeting_code(code):
        await websocket.accept()
        await _send_error(websocket, "invalid_meeting_code", "Invalid meeting ID format.")
        await websocket.close(code=4400, reason="Invalid meeting ID")
        return

    await websocket.accept()

    # Step 1: Wait for initial authenticate message within configured timeout
    try:
        raw_auth = await asyncio.wait_for(
            websocket.receive_text(),
            timeout=settings.ws_auth_timeout_seconds,
        )
    except asyncio.TimeoutError:
        await _send_error(websocket, "auth_timeout", "Authentication timed out.")
        await websocket.close(code=4401, reason="Authentication timeout")
        return
    except WebSocketDisconnect:
        return

    if len(raw_auth.encode("utf-8")) > settings.ws_max_message_bytes:
        await _send_error(websocket, "payload_too_large", "Authentication message too large.")
        await websocket.close(code=1009, reason="Payload too large")
        return

    try:
        auth_msg = json.loads(raw_auth)
    except json.JSONDecodeError:
        await _send_error(websocket, "invalid_json", "Expected JSON authentication message.")
        await websocket.close(code=4401, reason="Invalid authentication payload")
        return

    if not isinstance(auth_msg, dict) or auth_msg.get("type") != "authenticate":
        await _send_error(
            websocket, "auth_required", "First message must have type 'authenticate'."
        )
        await websocket.close(code=4401, reason="Authentication required")
        return

    session_token = auth_msg.get("session_token")
    if not isinstance(session_token, str) or not session_token.strip():
        await _send_error(websocket, "unauthorized", "Missing participant session token.")
        await websocket.close(code=4401, reason="Missing session token")
        return

    # Validate meeting and participant membership in SQLite
    with _scoped_db(websocket) as db:
        meeting = db.scalar(select(Meeting).where(Meeting.meeting_code == code))
        if meeting is None:
            await _send_error(websocket, "not_found", "Meeting not found.")
            await websocket.close(code=4404, reason="Meeting not found")
            return

        if meeting.status in ("completed", "cancelled"):
            await _send_error(
                websocket,
                "meeting_ended",
                f"This meeting has already been {meeting.status}.",
            )
            await websocket.close(code=4403, reason="Meeting closed")
            return

        if meeting.status != "active":
            await _send_error(
                websocket,
                "meeting_not_started",
                "This meeting is not active yet.",
            )
            await websocket.close(code=4403, reason="Meeting not active")
            return

        token_hash = hash_token(session_token.strip())
        participant = db.scalar(
            select(Participant).where(
                Participant.meeting_id == meeting.id,
                Participant.session_token_hash == token_hash,
            )
        )
        if participant is None:
            await _send_error(
                websocket, "unauthorized", "Invalid participant session for this meeting."
            )
            await websocket.close(code=4401, reason="Invalid session")
            return

        if participant.left_at is not None:
            await _send_error(
                websocket,
                "session_closed",
                "This participant session has already ended or been removed.",
            )
            await websocket.close(code=4403, reason="Session inactive")
            return

        participant_id = participant.id
        display_name = participant.display_name
        role = participant.role

    initial_audio = bool(auth_msg.get("audio_on", True))
    initial_video = bool(auth_msg.get("video_on", True))

    conn_id = ws_manager.new_connection_id()
    conn = ActiveConnection(
        connection_id=conn_id,
        websocket=websocket,
        meeting_code=code,
        participant_id=participant_id,
        display_name=display_name,
        role=role,
        audio_on=initial_audio,
        video_on=initial_video,
        screen_sharing=False,
    )

    is_fresh_join = await ws_manager.register_connection(conn)

    # Confirm authentication + send full room state & ICE servers
    await websocket.send_json(
        {
            "type": "authenticated",
            "meeting_code": code,
            "participant_id": participant_id,
            "display_name": display_name,
            "role": role,
            "ice_servers": build_ice_servers_for_participant(f"p{participant_id}"),
        }
    )

    await websocket.send_json(
        {
            "type": "room_state",
            "meeting_code": code,
            "meeting_status": "active",
            "participants": ws_manager.get_room_participants(code),
        }
    )

    if is_fresh_join:
        await ws_manager.broadcast_to_room(
            code,
            {
                "type": "participant_joined",
                "participant": conn.to_public_dict(),
            },
            exclude_participant_id=participant_id,
        )

    explicitly_closed = False

    try:
        while True:
            raw_msg = await websocket.receive_text()
            if len(raw_msg.encode("utf-8")) > settings.ws_max_message_bytes:
                await _send_error(
                    websocket, "payload_too_large", "Message exceeds maximum allowed size."
                )
                continue

            try:
                msg = json.loads(raw_msg)
            except json.JSONDecodeError:
                await _send_error(websocket, "invalid_json", "Invalid JSON message.")
                continue

            if not isinstance(msg, dict) or not isinstance(msg.get("type"), str):
                await _send_error(websocket, "invalid_message", "Message must include string 'type'.")
                continue

            msg_type = msg["type"]

            if msg_type == "ping":
                await websocket.send_json({"type": "pong", "ts": msg.get("ts")})
                continue

            if msg_type in ("offer", "answer", "ice_candidate"):
                target_id = msg.get("target_participant_id")
                if not isinstance(target_id, int):
                    await _send_error(
                        websocket, "invalid_target", "target_participant_id must be an integer."
                    )
                    continue
                if target_id == participant_id:
                    await _send_error(
                        websocket, "invalid_target", "Cannot signal to self."
                    )
                    continue

                target_conn = ws_manager.get_connection(code, target_id)
                if target_conn is None:
                    await _send_error(
                        websocket,
                        "target_not_in_room",
                        "Target participant is not connected to this meeting.",
                    )
                    continue

                outbound: Dict[str, Any] = {
                    "type": msg_type,
                    "from_participant_id": participant_id,
                    "target_participant_id": target_id,
                }
                if msg_type in ("offer", "answer"):
                    if not isinstance(msg.get("sdp"), dict):
                        await _send_error(websocket, "invalid_sdp", "Expected SDP object.")
                        continue
                    outbound["sdp"] = msg["sdp"]
                else:
                    if not isinstance(msg.get("candidate"), dict):
                        await _send_error(
                            websocket, "invalid_candidate", "Expected ICE candidate object."
                        )
                        continue
                    outbound["candidate"] = msg["candidate"]

                await ws_manager.send_to_participant(code, target_id, outbound)
                continue

            if msg_type == "media_state":
                conn.audio_on = bool(msg.get("audio_on", conn.audio_on))
                conn.video_on = bool(msg.get("video_on", conn.video_on))
                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "media_state",
                        "participant_id": participant_id,
                        "audio_on": conn.audio_on,
                        "video_on": conn.video_on,
                    },
                )
                continue

            if msg_type == "screen_share_state":
                conn.screen_sharing = bool(msg.get("screen_sharing", False))
                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "screen_share_state",
                        "participant_id": participant_id,
                        "screen_sharing": conn.screen_sharing,
                    },
                )
                continue

            if msg_type == "chat_message":
                text = msg.get("text")
                if not isinstance(text, str) or not text.strip() or len(text) > 1000:
                    await _send_error(
                        websocket,
                        "invalid_chat",
                        "Chat message must be 1 to 1000 characters.",
                    )
                    continue
                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "chat_message",
                        "id": uuid.uuid4().hex,
                        "sender_id": participant_id,
                        "sender_name": display_name,
                        "sender_role": role,
                        "text": text.strip(),
                        "timestamp": utc_now().isoformat(),
                    },
                )
                continue

            if msg_type == "reaction":
                emoji = msg.get("emoji")
                if not isinstance(emoji, str) or not emoji.strip() or len(emoji) > 16:
                    await _send_error(websocket, "invalid_reaction", "Invalid reaction.")
                    continue
                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "reaction",
                        "participant_id": participant_id,
                        "display_name": display_name,
                        "emoji": emoji.strip(),
                    },
                )
                continue

            if msg_type == "mute_all":
                if role != "host":
                    await _send_error(
                        websocket, "forbidden", "Only the host can mute all participants."
                    )
                    continue

                room = ws_manager.rooms.get(code, {})
                for pid, peer_conn in list(room.items()):
                    if pid != participant_id:
                        peer_conn.audio_on = False
                        await ws_manager.send_to_participant(
                            code,
                            pid,
                            {
                                "type": "force_mute",
                                "issued_by": participant_id,
                                "reason": "Host muted all participants.",
                            },
                        )
                        await ws_manager.broadcast_to_room(
                            code,
                            {
                                "type": "media_state",
                                "participant_id": pid,
                                "audio_on": False,
                                "video_on": peer_conn.video_on,
                            },
                        )
                continue

            if msg_type == "remove_participant":
                if role != "host":
                    await _send_error(
                        websocket, "forbidden", "Only the host can remove participants."
                    )
                    continue

                target_id = msg.get("target_participant_id")
                if not isinstance(target_id, int) or target_id == participant_id:
                    await _send_error(
                        websocket,
                        "invalid_target",
                        "Select another participant in this meeting to remove.",
                    )
                    continue

                target_conn = ws_manager.get_connection(code, target_id)
                if target_conn is None:
                    await _send_error(
                        websocket,
                        "target_not_in_room",
                        "Target participant is not in this meeting.",
                    )
                    continue

                # Invalidate session in SQLite so removed guest cannot reconnect with same token
                _mark_participant_left_in_db(websocket, code, target_id)

                await ws_manager.send_to_participant(
                    code,
                    target_id,
                    {
                        "type": "participant_removed",
                        "reason": "You were removed from the meeting by the host.",
                    },
                )
                await ws_manager.handle_explicit_leave(code, target_id, reason="removed")
                continue

            await _send_error(
                websocket, "unsupported_type", f"Unsupported message type '{msg_type}'."
            )

    except WebSocketDisconnect:
        pass
    finally:
        if not explicitly_closed:
            await ws_manager.handle_disconnect(
                meeting_code=code,
                participant_id=participant_id,
                connection_id=conn_id,
                grace_seconds=settings.ws_reconnect_grace_seconds,
                on_final_disconnect=lambda mc, pid: _mark_participant_left_in_db(
                    websocket, mc, pid
                ),
            )
