import pytest
from sqlalchemy import inspect, text

from app.config import get_settings
from app.database import create_db_engine, init_db
from app.services.ws_manager import ws_manager


@pytest.fixture(autouse=True)
def reset_host_tools_ws_state(monkeypatch):
    monkeypatch.setenv("WS_RECONNECT_GRACE_SECONDS", "0")
    monkeypatch.setenv("WS_EMPTY_MEETING_GRACE_SECONDS", "30")
    get_settings.cache_clear()
    ws_manager.rooms.clear()
    ws_manager.waiting_rooms.clear()
    ws_manager.room_permissions.clear()
    ws_manager.occupied_meetings.clear()
    ws_manager.room_generations.clear()
    yield
    ws_manager.rooms.clear()
    ws_manager.waiting_rooms.clear()
    ws_manager.room_permissions.clear()
    ws_manager.occupied_meetings.clear()
    ws_manager.room_generations.clear()
    get_settings.cache_clear()


def _create_instant_with_host(client):
    created = client.post("/api/meetings/instant", json={"title": "Host Tools Room"}).json()
    code = created["meeting_code"]
    host_token = created["host_token"]
    host_join = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host Alex"},
        headers={"X-Host-Token": host_token},
    ).json()
    return code, host_token, host_join


def test_lock_meeting_rejects_new_guests_and_guest_cannot_update_permissions(client):
    code, host_token, _host_join = _create_instant_with_host(client)

    # Guest cannot toggle lock or permissions via REST
    unauth = client.patch(
        f"/api/meetings/{code}/permissions",
        json={"is_locked": True},
    )
    assert unauth.status_code == 403

    # Host locks the meeting via REST
    locked = client.patch(
        f"/api/meetings/{code}/permissions",
        headers={"X-Host-Token": host_token},
        json={"is_locked": True},
    )
    assert locked.status_code == 200
    assert locked.json()["is_locked"] is True

    # Guest trying to join locked meeting is rejected (403)
    guest_attempt = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Blocked Guest"},
    )
    assert guest_attempt.status_code == 403
    assert "locked" in guest_attempt.json()["detail"].lower()

    # Host can still join when meeting is locked
    host_rejoin = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host Rejoin"},
        headers={"X-Host-Token": host_token},
    )
    assert host_rejoin.status_code == 201


def test_waiting_room_isolates_guest_until_host_admits(client):
    code, host_token, host_join = _create_instant_with_host(client)

    # Host enables waiting room
    res = client.patch(
        f"/api/meetings/{code}/permissions",
        headers={"X-Host-Token": host_token},
        json={"waiting_room_enabled": True},
    )
    assert res.status_code == 200
    assert res.json()["waiting_room_enabled"] is True

    # Guest joins -> placed in waiting room (admitted=False)
    guest_join = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Waiting Guest"},
    ).json()
    assert guest_join["admitted"] is False
    guest_id = guest_join["participant"]["id"]

    # Waiting guest cannot access ICE servers or active participants endpoint
    assert (
        client.get(
            f"/api/meetings/{code}/ice-servers",
            headers={"X-Session-Token": guest_join["session_token"]},
        ).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/meetings/{code}/participants",
            headers={"X-Session-Token": guest_join["session_token"]},
        ).status_code
        == 403
    )

    with client.websocket_connect(f"/ws/meetings/{code}") as host_ws:
        host_ws.send_json({"type": "authenticate", "session_token": host_join["session_token"]})
        assert host_ws.receive_json()["type"] == "authenticated"
        assert host_ws.receive_json()["type"] == "room_state"

        with client.websocket_connect(f"/ws/meetings/{code}") as guest_ws:
            guest_ws.send_json({"type": "authenticate", "session_token": guest_join["session_token"]})
            g_auth = guest_ws.receive_json()
            assert g_auth["type"] == "authenticated"
            assert g_auth["admitted"] is False
            assert g_auth["ice_servers"] == []

            g_wait = guest_ws.receive_json()
            assert g_wait["type"] == "waiting_room_state"
            assert g_wait["admitted"] is False

            # Host receives waiting_room_list notification
            w_list = host_ws.receive_json()
            assert w_list["type"] == "waiting_room_list"
            assert len(w_list["participants"]) == 1
            assert w_list["participants"][0]["participant_id"] == guest_id

            # Host sends a chat message while guest is waiting -> waiting guest MUST NOT receive it
            host_ws.send_json({"type": "chat_message", "text": "Host-only before admit"})
            host_chat = host_ws.receive_json()
            assert host_chat["type"] == "chat_message"

            # Waiting guest cannot send chat_message or admit_participant
            guest_ws.send_json({"type": "chat_message", "text": "Sneak into chat"})
            wait_err = guest_ws.receive_json()
            assert wait_err["type"] == "error"
            assert wait_err["code"] == "waiting_room_unadmitted"

            # Host admits the waiting guest
            host_ws.send_json({"type": "admit_participant", "target_participant_id": guest_id})

            admitted_evt = guest_ws.receive_json()
            assert admitted_evt["type"] == "admitted"
            assert isinstance(admitted_evt["ice_servers"], list) and len(admitted_evt["ice_servers"]) > 0

            guest_room_state = guest_ws.receive_json()
            assert guest_room_state["type"] == "room_state"
            assert len(guest_room_state["participants"]) == 2

            joined_evt = host_ws.receive_json()
            assert joined_evt["type"] == "participant_joined"
            assert joined_evt["participant"]["participant_id"] == guest_id

            updated_wlist = host_ws.receive_json()
            assert updated_wlist["type"] == "waiting_room_list"
            assert updated_wlist["participants"] == []


def test_participant_permissions_and_persistent_hand_status(client):
    code, _ht, host_join = _create_instant_with_host(client)
    guest_join = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Guest Maya"},
    ).json()

    with client.websocket_connect(f"/ws/meetings/{code}") as host_ws, client.websocket_connect(
        f"/ws/meetings/{code}"
    ) as guest_ws:
        host_ws.send_json({"type": "authenticate", "session_token": host_join["session_token"]})
        host_ws.receive_json()
        host_ws.receive_json()

        guest_ws.send_json(
            {
                "type": "authenticate",
                "session_token": guest_join["session_token"],
                "audio_on": False,
                "video_on": False,
            }
        )
        guest_ws.receive_json()
        guest_ws.receive_json()
        host_ws.receive_json()  # participant_joined

        # Guest cannot call update_permissions
        guest_ws.send_json({"type": "update_permissions", "permissions": {"is_locked": True}})
        forbidden = guest_ws.receive_json()
        assert forbidden["type"] == "error"
        assert forbidden["code"] == "forbidden"

        # Host turns all participant permissions off via WS
        host_ws.send_json({"type": "update_permissions", "permissions": {"turn_all_off": True}})
        h_perm = host_ws.receive_json()
        g_perm = guest_ws.receive_json()
        assert h_perm["type"] == "permissions_updated"
        assert g_perm["permissions"]["allow_participant_chat"] is False
        assert g_perm["permissions"]["allow_participant_unmute"] is False
        assert g_perm["permissions"]["allow_participant_video"] is False
        assert g_perm["permissions"]["allow_participant_rename"] is False
        assert g_perm["permissions"]["allow_participant_share"] is False

        # Guest tries to send chat, unmute, start video, rename, share -> all blocked
        guest_ws.send_json({"type": "chat_message", "text": "Blocked"})
        assert guest_ws.receive_json()["code"] == "chat_disabled"

        guest_ws.send_json({"type": "rename_self", "display_name": "New Name"})
        assert guest_ws.receive_json()["code"] == "rename_disabled"

        guest_ws.send_json({"type": "screen_share_state", "screen_sharing": True})
        assert guest_ws.receive_json()["code"] == "share_disabled"
        assert guest_ws.receive_json()["type"] == "force_stop_share"

        guest_ws.send_json({"type": "media_state", "audio_on": True, "video_on": False})
        assert guest_ws.receive_json()["code"] == "unmute_disabled"
        assert guest_ws.receive_json()["type"] == "force_mute"
        host_ws.receive_json()  # media_state broadcast
        guest_ws.receive_json()  # media_state broadcast

        # Guest raises hand and sets BRB status; third late-joiner receives them in room_state
        guest_ws.send_json({"type": "hand_state", "hand_raised": True})
        assert host_ws.receive_json()["type"] == "hand_state"
        assert guest_ws.receive_json()["type"] == "hand_state"

        guest_ws.send_json({"type": "status_state", "status_badge": "brb"})
        assert host_ws.receive_json()["type"] == "status_state"
        assert guest_ws.receive_json()["type"] == "status_state"

        third_join = client.post(
            f"/api/meetings/{code}/join",
            json={"display_name": "Late Joiner"},
        ).json()
        with client.websocket_connect(f"/ws/meetings/{code}") as third_ws:
            third_ws.send_json({"type": "authenticate", "session_token": third_join["session_token"]})
            third_ws.receive_json()  # authenticated
            room_state = third_ws.receive_json()
            maya = next(
                p for p in room_state["participants"] if p["participant_id"] == guest_join["participant"]["id"]
            )
            assert maya["hand_raised"] is True
            assert maya["status_badge"] == "brb"


def test_non_destructive_additive_sqlite_migration_preserves_legacy_rows(tmp_path):
    legacy_db_path = tmp_path / "legacy_prod.db"
    engine = create_db_engine(f"sqlite:///{legacy_db_path}")

    with engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE users (
                    id INTEGER PRIMARY KEY,
                    name VARCHAR(120) NOT NULL,
                    email VARCHAR(255) UNIQUE NOT NULL,
                    avatar_url VARCHAR(512),
                    created_at DATETIME NOT NULL
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE meetings (
                    id INTEGER PRIMARY KEY,
                    meeting_code VARCHAR(16) UNIQUE NOT NULL,
                    host_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
                    title VARCHAR(200) NOT NULL,
                    description TEXT NOT NULL,
                    meeting_type VARCHAR(20) NOT NULL,
                    scheduled_at DATETIME,
                    duration_minutes INTEGER NOT NULL,
                    timezone VARCHAR(64) NOT NULL,
                    status VARCHAR(20) NOT NULL,
                    host_video_enabled BOOLEAN NOT NULL,
                    participant_video_enabled BOOLEAN NOT NULL,
                    host_token_hash VARCHAR(64),
                    created_at DATETIME NOT NULL,
                    started_at DATETIME,
                    ended_at DATETIME
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE participants (
                    id INTEGER PRIMARY KEY,
                    meeting_id INTEGER NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
                    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                    display_name VARCHAR(120) NOT NULL,
                    role VARCHAR(20) NOT NULL,
                    joined_at DATETIME NOT NULL,
                    left_at DATETIME,
                    session_token_hash VARCHAR(64) UNIQUE NOT NULL
                )
                """
            )
        )
        conn.execute(
            text(
                "INSERT INTO users (id, name, email, avatar_url, created_at) "
                "VALUES (1, 'Alex Morgan', 'alex.morgan@example.com', NULL, '2026-12-12T00:00:00Z')"
            )
        )
        conn.execute(
            text(
                "INSERT INTO meetings (id, meeting_code, host_id, title, description, meeting_type, "
                "scheduled_at, duration_minutes, timezone, status, host_video_enabled, participant_video_enabled, "
                "host_token_hash, created_at, started_at, ended_at) "
                "VALUES (1, '8421904312', 1, 'Legacy Meeting', 'Preserved row', 'scheduled', "
                "'2026-12-20T10:00:00Z', 45, 'UTC', 'scheduled', 1, 1, NULL, '2026-12-12T00:00:00Z', NULL, NULL)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO participants (id, meeting_id, user_id, display_name, role, joined_at, left_at, session_token_hash) "
                "VALUES (1, 1, 1, 'Alex Morgan', 'host', '2026-12-12T00:00:00Z', NULL, 'legacy-hash-1')"
            )
        )

    init_db(engine)

    inspector = inspect(engine)
    meeting_cols = {c["name"] for c in inspector.get_columns("meetings")}
    participant_cols = {c["name"] for c in inspector.get_columns("participants")}
    assert "waiting_room_enabled" in meeting_cols
    assert "is_locked" in meeting_cols
    assert "allow_participant_share" in meeting_cols
    assert "admitted" in participant_cols
    assert inspector.has_table("chat_conversations")
    assert inspector.has_table("chat_messages")

    with engine.connect() as conn:
        row = conn.execute(
            text(
                "SELECT title, waiting_room_enabled, is_locked, allow_participant_unmute "
                "FROM meetings WHERE meeting_code = '8421904312'"
            )
        ).first()
        p_row = conn.execute(
            text("SELECT display_name, admitted FROM participants WHERE id = 1")
        ).first()

    assert row is not None
    assert row[0] == "Legacy Meeting"
    assert bool(row[1]) is False
    assert bool(row[2]) is False
    assert bool(row[3]) is True
    assert p_row is not None
    assert p_row[0] == "Alex Morgan"
    assert bool(p_row[1]) is True
    engine.dispose()

