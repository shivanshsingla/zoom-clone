import asyncio
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional, Set, Tuple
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
    admitted: bool = True
    audio_on: bool = True
    video_on: bool = True
    screen_sharing: bool = False
    hand_raised: bool = False
    status_badge: Optional[str] = None
    connected_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))

    def to_public_dict(self) -> Dict[str, Any]:
        return {
            "participant_id": self.participant_id,
            "display_name": self.display_name,
            "role": self.role,
            "audio_on": self.audio_on,
            "video_on": self.video_on,
            "screen_sharing": self.screen_sharing,
            "hand_raised": self.hand_raised,
            "status_badge": self.status_badge,
        }

    def to_waiting_dict(self) -> Dict[str, Any]:
        return {
            "participant_id": self.participant_id,
            "display_name": self.display_name,
            "joined_at": self.connected_at.isoformat(),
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
        self.waiting_rooms: Dict[str, Dict[int, ActiveConnection]] = {}
        self.room_permissions: Dict[str, Dict[str, bool]] = {}
        self.pending_disconnects: Dict[Tuple[str, int], asyncio.Task] = {}
        self.occupied_meetings: Set[str] = set()
        self.pending_empty_ends: Dict[str, asyncio.Task] = {}
        self.room_generations: Dict[str, int] = {}

    def new_connection_id(self) -> str:
        return uuid.uuid4().hex

    def get_room_participants(self, meeting_code: str) -> List[Dict[str, Any]]:
        room = self.rooms.get(meeting_code, {})
        return [conn.to_public_dict() for conn in room.values()]

    def get_waiting_participants(self, meeting_code: str) -> List[Dict[str, Any]]:
        waiting = self.waiting_rooms.get(meeting_code, {})
        return [conn.to_waiting_dict() for conn in waiting.values()]

    def get_waiting_connection(
        self, meeting_code: str, participant_id: int
    ) -> Optional[ActiveConnection]:
        return self.waiting_rooms.get(meeting_code, {}).get(participant_id)

    def set_room_permissions(self, meeting_code: str, perms: Dict[str, bool]) -> None:
        self.room_permissions[meeting_code] = dict(perms)

    def get_room_permissions(self, meeting_code: str) -> Optional[Dict[str, bool]]:
        return self.room_permissions.get(meeting_code)

    async def register_waiting_connection(self, conn: ActiveConnection) -> None:
        waiting = self.waiting_rooms.setdefault(conn.meeting_code, {})
        previous = waiting.get(conn.participant_id)
        waiting[conn.participant_id] = conn
        if previous is not None and previous.connection_id != conn.connection_id:
            try:
                await previous.websocket.close(code=4001, reason="Replaced by newer connection")
            except Exception:
                pass

    def pop_waiting_connection(
        self, meeting_code: str, participant_id: int, connection_id: Optional[str] = None
    ) -> Optional[ActiveConnection]:
        waiting = self.waiting_rooms.get(meeting_code)
        if not waiting:
            return None
        current = waiting.get(participant_id)
        if current is None:
            return None
        if connection_id is not None and current.connection_id != connection_id:
            return None
        removed = waiting.pop(participant_id)
        if not waiting:
            self.waiting_rooms.pop(meeting_code, None)
        return removed

    async def send_to_hosts(self, meeting_code: str, payload: Dict[str, Any]) -> None:
        room = self.rooms.get(meeting_code, {})
        for conn in list(room.values()):
            if conn.role == "host":
                try:
                    await conn.websocket.send_json(payload)
                except Exception:
                    pass

    def get_connection(
        self, meeting_code: str, participant_id: int
    ) -> Optional[ActiveConnection]:
        return self.rooms.get(meeting_code, {}).get(participant_id)

    def cancel_empty_meeting_termination(self, meeting_code: str) -> None:
        """Invalidate any scheduled empty-room termination timer for meeting_code."""
        self.room_generations[meeting_code] = (
            self.room_generations.get(meeting_code, 0) + 1
        )
        pending_end = self.pending_empty_ends.pop(meeting_code, None)
        if pending_end and not pending_end.done():
            pending_end.cancel()

    def schedule_empty_meeting_termination(
        self,
        meeting_code: str,
        delay_seconds: float,
        on_empty_timeout: Optional[Callable[[str], Any]] = None,
    ) -> None:
        """
        Schedule automatic completion for a previously occupied meeting once empty.
        Uses room_generations to prevent races with concurrent reconnects/joins.
        """
        if on_empty_timeout is None or meeting_code not in self.occupied_meetings:
            return
        if self.rooms.get(meeting_code):
            return
        if any(k[0] == meeting_code for k in self.pending_disconnects):
            return

        existing_task = self.pending_empty_ends.pop(meeting_code, None)
        if existing_task and not existing_task.done():
            existing_task.cancel()

        expected_gen = self.room_generations.get(meeting_code, 0)

        async def _delayed_empty_end() -> None:
            try:
                if delay_seconds > 0:
                    await asyncio.sleep(delay_seconds)
                if self.room_generations.get(meeting_code, 0) != expected_gen:
                    return
                if self.rooms.get(meeting_code):
                    return
                if any(k[0] == meeting_code for k in self.pending_disconnects):
                    return
                ended = on_empty_timeout(meeting_code)
                if asyncio.iscoroutine(ended):
                    ended = await ended
                if ended:
                    self.occupied_meetings.discard(meeting_code)
            except asyncio.CancelledError:
                pass
            finally:
                if self.pending_empty_ends.get(meeting_code) is asyncio.current_task():
                    self.pending_empty_ends.pop(meeting_code, None)

        self.pending_empty_ends[meeting_code] = asyncio.create_task(_delayed_empty_end())

    async def register_connection(self, conn: ActiveConnection) -> bool:
        """
        Register an authenticated connection.
        Returns True if participant is newly active in the room (should broadcast join),
        or False if replacing/reconnecting an existing active participant session.
        """
        self.occupied_meetings.add(conn.meeting_code)
        self.cancel_empty_meeting_termination(conn.meeting_code)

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
        empty_grace_seconds: float = 0.0,
        on_empty_timeout: Optional[Callable[[str], Any]] = None,
    ) -> None:
        """
        Handle unexpected WebSocket close.
        If connection_id is already stale (superseded by refresh), do nothing.
        Otherwise wait grace_seconds; if participant did not reconnect, finalize departure,
        and schedule meeting auto-termination if no participants remain connected.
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
                if not self.rooms.get(meeting_code):
                    self.schedule_empty_meeting_termination(
                        meeting_code, empty_grace_seconds, on_empty_timeout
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
                return
            finally:
                if self.pending_disconnects.get(key) is asyncio.current_task():
                    self.pending_disconnects.pop(key, None)

            if not self.rooms.get(meeting_code):
                self.schedule_empty_meeting_termination(
                    meeting_code, empty_grace_seconds, on_empty_timeout
                )

        self.pending_disconnects[key] = asyncio.create_task(_delayed_cleanup())

    async def handle_explicit_leave(
        self,
        meeting_code: str,
        participant_id: int,
        reason: str = "left",
        empty_grace_seconds: float = 0.0,
        on_empty_timeout: Optional[Callable[[str], Any]] = None,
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

        if not self.rooms.get(meeting_code):
            self.schedule_empty_meeting_termination(
                meeting_code, empty_grace_seconds, on_empty_timeout
            )

    async def broadcast_meeting_ended(self, meeting_code: str) -> None:
        """Notify every connected & waiting peer that the host ended the meeting and close room."""
        self.cancel_empty_meeting_termination(meeting_code)
        self.occupied_meetings.discard(meeting_code)
        self.room_permissions.pop(meeting_code, None)
        room = self.rooms.pop(meeting_code, {})
        waiting = self.waiting_rooms.pop(meeting_code, {})
        for key in [k for k in list(self.pending_disconnects.keys()) if k[0] == meeting_code]:
            task = self.pending_disconnects.pop(key, None)
            if task and not task.done():
                task.cancel()

        for conn in list(room.values()) + list(waiting.values()):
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

    async def shutdown(self) -> None:
        """Cancel all background disconnect/empty-room timers during app shutdown."""
        for task in list(self.pending_disconnects.values()):
            if not task.done():
                task.cancel()
        self.pending_disconnects.clear()
        for task in list(self.pending_empty_ends.values()):
            if not task.done():
                task.cancel()
        self.pending_empty_ends.clear()
        self.rooms.clear()
        self.waiting_rooms.clear()
        self.room_permissions.clear()
        self.occupied_meetings.clear()
        self.room_generations.clear()


ws_manager = MeetingConnectionManager()
