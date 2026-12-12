import asyncio
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional, Tuple
import uuid

from fastapi import WebSocket


@dataclass
class ActiveConnection:
    connection_id: str
    websocket: WebSocket
    meeting_code: str
    participant_id: int
    display_name: str
    role: str
    audio_on: bool = True
    video_on: bool = True
    screen_sharing: bool = False
    connected_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def to_public_dict(self) -> Dict[str, Any]:
        return {
            "participant_id": self.participant_id,
            "display_name": self.display_name,
            "role": self.role,
            "audio_on": self.audio_on,
            "video_on": self.video_on,
            "screen_sharing": self.screen_sharing,
        }


class MeetingConnectionManager:
    """
    In-memory WebSocket connection registry for single-worker FastAPI deployment.

    Tracks active meeting rooms, enforces single active socket per participant_id
    with safe connection_id checks, and supports a short reconnection grace period
    so page refreshes do not drop or duplicate participants.
    """

    def __init__(self) -> None:
        self.rooms: Dict[str, Dict[int, ActiveConnection]] = {}
        self.pending_disconnects: Dict[Tuple[str, int], asyncio.Task] = {}

    def new_connection_id(self) -> str:
        return uuid.uuid4().hex

    def get_room_participants(self, meeting_code: str) -> List[Dict[str, Any]]:
        room = self.rooms.get(meeting_code, {})
        return [conn.to_public_dict() for conn in room.values()]

    def get_connection(
        self, meeting_code: str, participant_id: int
    ) -> Optional[ActiveConnection]:
        return self.rooms.get(meeting_code, {}).get(participant_id)

    async def register_connection(self, conn: ActiveConnection) -> bool:
        """
        Register an authenticated connection.
        Returns True if participant is newly active in the room (should broadcast join),
        or False if replacing/reconnecting an existing active participant session.
        """
        key = (conn.meeting_code, conn.participant_id)
        pending = self.pending_disconnects.pop(key, None)
        if pending and not pending.done():
            pending.cancel()

        room = self.rooms.setdefault(conn.meeting_code, {})
        previous = room.get(conn.participant_id)
        room[conn.participant_id] = conn

        if previous is not None and previous.connection_id != conn.connection_id:
            try:
                await previous.websocket.close(code=4001, reason="Replaced by newer connection")
            except Exception:
                pass
            return False

        return pending is None

    async def send_to_participant(
        self, meeting_code: str, participant_id: int, payload: Dict[str, Any]
    ) -> bool:
        conn = self.get_connection(meeting_code, participant_id)
        if conn is None:
            return False
        try:
            await conn.websocket.send_json(payload)
            return True
        except Exception:
            return False

    async def broadcast_to_room(
        self,
        meeting_code: str,
        payload: Dict[str, Any],
        exclude_participant_id: Optional[int] = None,
    ) -> None:
        room = self.rooms.get(meeting_code, {})
        targets = [
            conn
            for pid, conn in list(room.items())
            if exclude_participant_id is None or pid != exclude_participant_id
        ]
        for conn in targets:
            try:
                await conn.websocket.send_json(payload)
            except Exception:
                pass

    def _remove_if_current(
        self, meeting_code: str, participant_id: int, connection_id: str
    ) -> Optional[ActiveConnection]:
        room = self.rooms.get(meeting_code)
        if not room:
            return None
        current = room.get(participant_id)
        if current is None or current.connection_id != connection_id:
            return None
        removed = room.pop(participant_id)
        if not room:
            self.rooms.pop(meeting_code, None)
        return removed

    async def handle_disconnect(
        self,
        meeting_code: str,
        participant_id: int,
        connection_id: str,
        grace_seconds: float,
        on_final_disconnect: Callable[[str, int], None],
    ) -> None:
        """
        Handle unexpected WebSocket close.
        If connection_id is already stale (superseded by refresh), do nothing.
        Otherwise wait grace_seconds; if participant did not reconnect, finalize departure.
        """
        room = self.rooms.get(meeting_code)
        if not room:
            return
        current = room.get(participant_id)
        if current is None or current.connection_id != connection_id:
            return

        if grace_seconds <= 0:
            removed = self._remove_if_current(meeting_code, participant_id, connection_id)
            if removed is not None:
                on_final_disconnect(meeting_code, participant_id)
                await self.broadcast_to_room(
                    meeting_code,
                    {
                        "type": "participant_left",
                        "participant_id": participant_id,
                        "reason": "disconnected",
                    },
                )
            return

        key = (meeting_code, participant_id)
        existing_task = self.pending_disconnects.pop(key, None)
        if existing_task and not existing_task.done():
            existing_task.cancel()

        async def _delayed_cleanup() -> None:
            try:
                await asyncio.sleep(grace_seconds)
                removed = self._remove_if_current(meeting_code, participant_id, connection_id)
                if removed is not None:
                    on_final_disconnect(meeting_code, participant_id)
                    await self.broadcast_to_room(
                        meeting_code,
                        {
                            "type": "participant_left",
                            "participant_id": participant_id,
                            "reason": "disconnected",
                        },
                    )
            except asyncio.CancelledError:
                pass
            finally:
                self.pending_disconnects.pop(key, None)

        self.pending_disconnects[key] = asyncio.create_task(_delayed_cleanup())

    async def handle_explicit_leave(
        self, meeting_code: str, participant_id: int, reason: str = "left"
    ) -> None:
        """Immediately remove participant and notify peers (REST leave or host remove)."""
        key = (meeting_code, participant_id)
        pending = self.pending_disconnects.pop(key, None)
        if pending and not pending.done():
            pending.cancel()

        room = self.rooms.get(meeting_code)
        if room and participant_id in room:
            conn = room.pop(participant_id)
            if not room:
                self.rooms.pop(meeting_code, None)
            try:
                await conn.websocket.close(
                    code=4403 if reason == "removed" else 1000,
                    reason=reason,
                )
            except Exception:
                pass

        await self.broadcast_to_room(
            meeting_code,
            {
                "type": "participant_left",
                "participant_id": participant_id,
                "reason": reason,
            },
        )

    async def broadcast_meeting_ended(self, meeting_code: str) -> None:
        """Notify every connected peer that the host ended the meeting and close room."""
        room = self.rooms.pop(meeting_code, {})
        for key in [k for k in list(self.pending_disconnects.keys()) if k[0] == meeting_code]:
            task = self.pending_disconnects.pop(key, None)
            if task and not task.done():
                task.cancel()

        for conn in list(room.values()):
            try:
                await conn.websocket.send_json(
                    {
                        "type": "meeting_ended",
                        "meeting_code": meeting_code,
                        "reason": "The host ended this meeting.",
                    }
                )
                await conn.websocket.close(code=1000, reason="Meeting ended")
            except Exception:
                pass


ws_manager = MeetingConnectionManager()
