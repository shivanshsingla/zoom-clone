import asyncio
from datetime import datetime, timezone
import json
from typing import Any, Dict, Optional
import uuid

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.config import get_settings
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.services.lifecycle import (
    auto_end_empty_meeting_for_app,
    mark_participant_left_for_app,
    scoped_db_from_app,
)
from app.services.meeting_service import meeting_permissions_dict
from app.services.ws_manager import ActiveConnection, ws_manager
from app.utils.ice import build_ice_servers_for_participant
from app.utils.meeting_code import is_valid_meeting_code, normalize_meeting_code
from app.utils.security import hash_token

router = APIRouter(tags=["WebSocket Signaling"])


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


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
    with scoped_db_from_app(websocket.app) as db:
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
        is_admitted = bool(participant.admitted)
        meeting_title = meeting.title
        meeting_perms = meeting_permissions_dict(meeting)

    ws_manager.set_room_permissions(code, meeting_perms)

    initial_audio = bool(auth_msg.get("audio_on", True))
    initial_video = bool(auth_msg.get("video_on", True))
    if role != "host":
        if not meeting_perms["allow_participant_unmute"]:
            initial_audio = False
        if not meeting_perms["allow_participant_video"]:
            initial_video = False

    conn_id = ws_manager.new_connection_id()
    conn = ActiveConnection(
        connection_id=conn_id,
        websocket=websocket,
        meeting_code=code,
        participant_id=participant_id,
        display_name=display_name,
        role=role,
        admitted=is_admitted,
        audio_on=initial_audio,
        video_on=initial_video,
        screen_sharing=False,
    )

    if not is_admitted:
        await ws_manager.register_waiting_connection(conn)
        await websocket.send_json(
            {
                "type": "authenticated",
                "meeting_code": code,
                "participant_id": participant_id,
                "display_name": display_name,
                "role": role,
                "admitted": False,
                "permissions": meeting_perms,
                "ice_servers": [],
            }
        )
        await websocket.send_json(
            {
                "type": "waiting_room_state",
                "meeting_code": code,
                "meeting_title": meeting_title,
                "admitted": False,
            }
        )
        await ws_manager.send_to_hosts(
            code,
            {
                "type": "waiting_room_list",
                "participants": ws_manager.get_waiting_participants(code),
            },
        )
    else:
        is_fresh_join = await ws_manager.register_connection(conn)

        # Confirm authentication + send full room state & ICE servers
        await websocket.send_json(
            {
                "type": "authenticated",
                "meeting_code": code,
                "participant_id": participant_id,
                "display_name": display_name,
                "role": role,
                "admitted": True,
                "permissions": meeting_perms,
                "ice_servers": build_ice_servers_for_participant(f"p{participant_id}"),
            }
        )

        await websocket.send_json(
            {
                "type": "room_state",
                "meeting_code": code,
                "meeting_status": "active",
                "permissions": meeting_perms,
                "participants": ws_manager.get_room_participants(code),
            }
        )

        if role == "host":
            waiting_list = ws_manager.get_waiting_participants(code)
            if waiting_list:
                await websocket.send_json(
                    {
                        "type": "waiting_room_list",
                        "participants": waiting_list,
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

            if not conn.admitted:
                await _send_error(
                    websocket,
                    "waiting_room_unadmitted",
                    "You are in the waiting room. Please wait for the host to admit you.",
                )
                continue

            active_perms = ws_manager.get_room_permissions(code) or meeting_perms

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
                req_audio = bool(msg.get("audio_on", conn.audio_on))
                req_video = bool(msg.get("video_on", conn.video_on))

                if role != "host":
                    if req_audio and not active_perms.get("allow_participant_unmute", True):
                        req_audio = False
                        await _send_error(
                            websocket,
                            "unmute_disabled",
                            "Host has disabled participant unmuting.",
                        )
                        await ws_manager.send_to_participant(
                            code,
                            participant_id,
                            {"type": "force_mute", "issued_by": 0, "reason": "Host disabled unmuting."},
                        )
                    if req_video and not active_perms.get("allow_participant_video", True):
                        req_video = False
                        await _send_error(
                            websocket,
                            "video_disabled",
                            "Host has disabled participant video.",
                        )
                        await ws_manager.send_to_participant(
                            code,
                            participant_id,
                            {"type": "force_video_off", "issued_by": 0, "reason": "Host disabled starting video."},
                        )

                conn.audio_on = req_audio
                conn.video_on = req_video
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
                req_sharing = bool(msg.get("screen_sharing", False))
                if req_sharing and role != "host" and not active_perms.get("allow_participant_share", True):
                    conn.screen_sharing = False
                    await _send_error(
                        websocket,
                        "share_disabled",
                        "Host has disabled participant screen sharing.",
                    )
                    await ws_manager.send_to_participant(
                        code,
                        participant_id,
                        {"type": "force_stop_share", "reason": "Host disabled participant screen sharing."},
                    )
                    continue

                conn.screen_sharing = req_sharing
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
                if role != "host" and not active_perms.get("allow_participant_chat", True):
                    await _send_error(
                        websocket,
                        "chat_disabled",
                        "Host has disabled in-meeting chat.",
                    )
                    continue

                text = msg.get("text")
                if not isinstance(text, str) or not text.strip() or len(text) > 1000:
                    await _send_error(
                        websocket,
                        "invalid_chat",
                        "Chat message must be 1 to 1000 characters.",
                    )
                    continue

                target_id = msg.get("target_participant_id")
                if target_id is not None:
                    if not isinstance(target_id, int) or target_id == participant_id:
                        await _send_error(
                            websocket, "invalid_target", "Select a valid recipient in this meeting."
                        )
                        continue
                    target_conn = ws_manager.get_connection(code, target_id)
                    if target_conn is None:
                        await _send_error(
                            websocket,
                            "target_not_in_room",
                            "Recipient is no longer in this meeting.",
                        )
                        continue
                    dm_payload = {
                        "type": "chat_message",
                        "id": uuid.uuid4().hex,
                        "sender_id": participant_id,
                        "sender_name": conn.display_name,
                        "sender_role": role,
                        "target_participant_id": target_id,
                        "target_name": target_conn.display_name,
                        "is_private": True,
                        "text": text.strip(),
                        "timestamp": utc_now().isoformat(),
                    }
                    await ws_manager.send_to_participant(code, target_id, dm_payload)
                    await ws_manager.send_to_participant(code, participant_id, dm_payload)
                    continue

                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "chat_message",
                        "id": uuid.uuid4().hex,
                        "sender_id": participant_id,
                        "sender_name": conn.display_name,
                        "sender_role": role,
                        "target_participant_id": None,
                        "target_name": None,
                        "is_private": False,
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
                        "display_name": conn.display_name,
                        "emoji": emoji.strip(),
                    },
                )
                continue

            if msg_type == "hand_state":
                conn.hand_raised = bool(msg.get("hand_raised", False))
                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "hand_state",
                        "participant_id": participant_id,
                        "display_name": conn.display_name,
                        "hand_raised": conn.hand_raised,
                    },
                )
                continue

            if msg_type == "status_state":
                raw_badge = msg.get("status_badge")
                allowed_badges = {"yes", "no", "slow_down", "speed_up", "coffee", "brb", None, ""}
                if raw_badge is not None and not isinstance(raw_badge, str):
                    await _send_error(websocket, "invalid_status", "Invalid status badge.")
                    continue
                clean_badge = raw_badge.strip() if isinstance(raw_badge, str) else None
                if clean_badge == "":
                    clean_badge = None
                if clean_badge not in allowed_badges:
                    await _send_error(websocket, "invalid_status", "Unsupported status badge.")
                    continue
                conn.status_badge = clean_badge
                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "status_state",
                        "participant_id": participant_id,
                        "display_name": conn.display_name,
                        "status_badge": conn.status_badge,
                    },
                )
                continue

            if msg_type == "rename_self":
                target_pid = participant_id
                if isinstance(msg.get("target_participant_id"), int):
                    if role != "host":
                        await _send_error(
                            websocket, "forbidden", "Only the host can rename other participants."
                        )
                        continue
                    target_pid = msg["target_participant_id"]
                elif role != "host" and not active_perms.get("allow_participant_rename", True):
                    await _send_error(
                        websocket, "rename_disabled", "Host has disabled participant renaming."
                    )
                    continue

                new_name = msg.get("display_name")
                if not isinstance(new_name, str) or not new_name.strip() or len(new_name.strip()) > 120:
                    await _send_error(
                        websocket, "invalid_name", "Display name must be 1 to 120 characters."
                    )
                    continue
                cleaned_name = new_name.strip()

                target_conn = ws_manager.get_connection(code, target_pid)
                if target_conn is None:
                    await _send_error(websocket, "target_not_in_room", "Participant is not in room.")
                    continue

                with scoped_db_from_app(websocket.app) as db:
                    p_row = db.scalar(select(Participant).where(Participant.id == target_pid))
                    if p_row is not None:
                        p_row.display_name = cleaned_name
                        db.commit()

                target_conn.display_name = cleaned_name
                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "participant_renamed",
                        "participant_id": target_pid,
                        "display_name": cleaned_name,
                    },
                )
                continue

            if msg_type == "update_permissions":
                if role != "host":
                    await _send_error(
                        websocket, "forbidden", "Only the host can modify meeting controls."
                    )
                    continue

                raw_perms = msg.get("permissions")
                if not isinstance(raw_perms, dict):
                    await _send_error(websocket, "invalid_permissions", "Expected permissions object.")
                    continue

                with scoped_db_from_app(websocket.app) as db:
                    m_row = db.scalar(select(Meeting).where(Meeting.meeting_code == code))
                    if m_row is None:
                        await _send_error(websocket, "not_found", "Meeting not found.")
                        continue
                    if raw_perms.get("turn_all_off"):
                        m_row.allow_participant_unmute = False
                        m_row.allow_participant_video = False
                        m_row.allow_participant_chat = False
                        m_row.allow_participant_rename = False
                        m_row.allow_participant_share = False
                    for key in (
                        "waiting_room_enabled",
                        "is_locked",
                        "allow_participant_unmute",
                        "allow_participant_video",
                        "allow_participant_chat",
                        "allow_participant_rename",
                        "allow_participant_share",
                    ):
                        if key in raw_perms and isinstance(raw_perms[key], bool):
                            setattr(m_row, key, raw_perms[key])
                    db.commit()
                    db.refresh(m_row)
                    updated_perms = meeting_permissions_dict(m_row)

                ws_manager.set_room_permissions(code, updated_perms)
                await ws_manager.broadcast_to_room(
                    code,
                    {"type": "permissions_updated", "permissions": updated_perms},
                )

                # Cooperatively stop non-host screen sharing if host disabled Share
                if not updated_perms["allow_participant_share"]:
                    room_map = ws_manager.rooms.get(code, {})
                    for pid, p_conn in list(room_map.items()):
                        if p_conn.role != "host" and p_conn.screen_sharing:
                            p_conn.screen_sharing = False
                            await ws_manager.send_to_participant(
                                code,
                                pid,
                                {
                                    "type": "force_stop_share",
                                    "reason": "Host disabled participant screen sharing.",
                                },
                            )
                            await ws_manager.broadcast_to_room(
                                code,
                                {
                                    "type": "screen_share_state",
                                    "participant_id": pid,
                                    "screen_sharing": False,
                                },
                            )
                continue

            if msg_type == "admit_participant":
                if role != "host":
                    await _send_error(
                        websocket, "forbidden", "Only the host can admit waiting participants."
                    )
                    continue
                target_id = msg.get("target_participant_id")
                if not isinstance(target_id, int):
                    await _send_error(websocket, "invalid_target", "target_participant_id must be an integer.")
                    continue
                waiting_conn = ws_manager.pop_waiting_connection(code, target_id)
                if waiting_conn is None:
                    await _send_error(websocket, "target_not_waiting", "Participant is not in the waiting room.")
                    continue

                with scoped_db_from_app(websocket.app) as db:
                    p_row = db.scalar(select(Participant).where(Participant.id == target_id))
                    if p_row is not None and p_row.left_at is None:
                        p_row.admitted = True
                        db.commit()

                waiting_conn.admitted = True
                await ws_manager.register_connection(waiting_conn)
                try:
                    await waiting_conn.websocket.send_json(
                        {
                            "type": "admitted",
                            "meeting_code": code,
                            "participant_id": target_id,
                            "permissions": ws_manager.get_room_permissions(code) or active_perms,
                            "ice_servers": build_ice_servers_for_participant(f"p{target_id}"),
                        }
                    )
                    await waiting_conn.websocket.send_json(
                        {
                            "type": "room_state",
                            "meeting_code": code,
                            "meeting_status": "active",
                            "permissions": ws_manager.get_room_permissions(code) or active_perms,
                            "participants": ws_manager.get_room_participants(code),
                        }
                    )
                except Exception:
                    pass

                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "participant_joined",
                        "participant": waiting_conn.to_public_dict(),
                    },
                    exclude_participant_id=target_id,
                )
                await ws_manager.send_to_hosts(
                    code,
                    {
                        "type": "waiting_room_list",
                        "participants": ws_manager.get_waiting_participants(code),
                    },
                )
                continue

            if msg_type == "admit_all":
                if role != "host":
                    await _send_error(
                        websocket, "forbidden", "Only the host can admit waiting participants."
                    )
                    continue
                waiting_items = list(ws_manager.waiting_rooms.get(code, {}).keys())
                for w_pid in waiting_items:
                    w_conn = ws_manager.pop_waiting_connection(code, w_pid)
                    if w_conn is None:
                        continue
                    with scoped_db_from_app(websocket.app) as db:
                        p_row = db.scalar(select(Participant).where(Participant.id == w_pid))
                        if p_row is not None and p_row.left_at is None:
                            p_row.admitted = True
                            db.commit()
                    w_conn.admitted = True
                    await ws_manager.register_connection(w_conn)
                    try:
                        await w_conn.websocket.send_json(
                            {
                                "type": "admitted",
                                "meeting_code": code,
                                "participant_id": w_pid,
                                "permissions": ws_manager.get_room_permissions(code) or active_perms,
                                "ice_servers": build_ice_servers_for_participant(f"p{w_pid}"),
                            }
                        )
                        await w_conn.websocket.send_json(
                            {
                                "type": "room_state",
                                "meeting_code": code,
                                "meeting_status": "active",
                                "permissions": ws_manager.get_room_permissions(code) or active_perms,
                                "participants": ws_manager.get_room_participants(code),
                            }
                        )
                    except Exception:
                        pass
                    await ws_manager.broadcast_to_room(
                        code,
                        {
                            "type": "participant_joined",
                            "participant": w_conn.to_public_dict(),
                        },
                        exclude_participant_id=w_pid,
                    )
                await ws_manager.send_to_hosts(
                    code,
                    {
                        "type": "waiting_room_list",
                        "participants": ws_manager.get_waiting_participants(code),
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

            if msg_type == "mute_participant":
                if role != "host":
                    await _send_error(websocket, "forbidden", "Only the host can mute participants.")
                    continue
                target_id = msg.get("target_participant_id")
                target_conn = ws_manager.get_connection(code, target_id) if isinstance(target_id, int) else None
                if target_conn is None or target_id == participant_id:
                    await _send_error(websocket, "target_not_in_room", "Target participant is not in this meeting.")
                    continue
                target_conn.audio_on = False
                await ws_manager.send_to_participant(
                    code,
                    target_id,
                    {"type": "force_mute", "issued_by": participant_id, "reason": "Host muted your microphone."},
                )
                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "media_state",
                        "participant_id": target_id,
                        "audio_on": False,
                        "video_on": target_conn.video_on,
                    },
                )
                continue

            if msg_type == "stop_participant_video":
                if role != "host":
                    await _send_error(websocket, "forbidden", "Only the host can stop participant video.")
                    continue
                target_id = msg.get("target_participant_id")
                target_conn = ws_manager.get_connection(code, target_id) if isinstance(target_id, int) else None
                if target_conn is None or target_id == participant_id:
                    await _send_error(websocket, "target_not_in_room", "Target participant is not in this meeting.")
                    continue
                target_conn.video_on = False
                await ws_manager.send_to_participant(
                    code,
                    target_id,
                    {"type": "force_video_off", "issued_by": participant_id, "reason": "Host stopped your video."},
                )
                await ws_manager.broadcast_to_room(
                    code,
                    {
                        "type": "media_state",
                        "participant_id": target_id,
                        "audio_on": target_conn.audio_on,
                        "video_on": False,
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
                waiting_target = ws_manager.get_waiting_connection(code, target_id) if target_conn is None else None
                if target_conn is None and waiting_target is None:
                    await _send_error(
                        websocket,
                        "target_not_in_room",
                        "Target participant is not in this meeting.",
                    )
                    continue

                # Invalidate session in SQLite so removed guest cannot reconnect with same token
                mark_participant_left_for_app(websocket.app, code, target_id)

                if waiting_target is not None:
                    popped = ws_manager.pop_waiting_connection(code, target_id)
                    if popped is not None:
                        try:
                            await popped.websocket.send_json(
                                {
                                    "type": "participant_removed",
                                    "reason": "The host did not admit you to this meeting.",
                                }
                            )
                            await popped.websocket.close(code=4403, reason="removed")
                        except Exception:
                            pass
                    await ws_manager.send_to_hosts(
                        code,
                        {
                            "type": "waiting_room_list",
                            "participants": ws_manager.get_waiting_participants(code),
                        },
                    )
                    continue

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
        if not conn.admitted:
            removed_waiting = ws_manager.pop_waiting_connection(code, participant_id, conn_id)
            if removed_waiting is not None:
                mark_participant_left_for_app(websocket.app, code, participant_id)
                await ws_manager.send_to_hosts(
                    code,
                    {
                        "type": "waiting_room_list",
                        "participants": ws_manager.get_waiting_participants(code),
                    },
                )
        elif not explicitly_closed:
            await ws_manager.handle_disconnect(
                meeting_code=code,
                participant_id=participant_id,
                connection_id=conn_id,
                grace_seconds=settings.ws_reconnect_grace_seconds,
                on_final_disconnect=lambda mc, pid: mark_participant_left_for_app(
                    websocket.app, mc, pid
                ),
                empty_grace_seconds=settings.ws_empty_meeting_grace_seconds,
                on_empty_timeout=lambda mc: auto_end_empty_meeting_for_app(
                    websocket.app, mc
                ),
            )
