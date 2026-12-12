import time

import pytest
from starlette.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.config import get_settings
from app.main import app
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.services.meeting_service import utc_now
from app.services.ws_manager import ws_manager
from app.utils.security import hash_token


@pytest.fixture(autouse=True)
def reset_ws_state(monkeypatch):
    monkeypatch.setenv("WS_RECONNECT_GRACE_SECONDS", "0")
    monkeypatch.setenv("WS_EMPTY_MEETING_GRACE_SECONDS", "30")
    get_settings.cache_clear()
    ws_manager.rooms.clear()
    ws_manager.occupied_meetings.clear()
    ws_manager.room_generations.clear()
    for t in list(ws_manager.pending_disconnects.values()):
        if not t.done():
            t.cancel()
    ws_manager.pending_disconnects.clear()
    for t in list(ws_manager.pending_empty_ends.values()):
        if not t.done():
            t.cancel()
    ws_manager.pending_empty_ends.clear()
    yield
    ws_manager.rooms.clear()
    ws_manager.occupied_meetings.clear()
    ws_manager.room_generations.clear()
    for t in list(ws_manager.pending_disconnects.values()):
        if not t.done():
            t.cancel()
    ws_manager.pending_disconnects.clear()
    for t in list(ws_manager.pending_empty_ends.values()):
        if not t.done():
            t.cancel()
    ws_manager.pending_empty_ends.clear()
    get_settings.cache_clear()


def _create_active_meeting_with_host_and_guest(client):
    created = client.post("/api/meetings/instant", json={"title": "WS Test Room"}).json()
    code = created["meeting_code"]
    host_token = created["host_token"]

    host_join = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Host Alex"},
        headers={"X-Host-Token": host_token},
    ).json()

    guest_join = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Guest Maya"},
    ).json()

    return code, host_token, host_join, guest_join


def test_ws_1_valid_authentication_and_room_state(client):
    code, _ht, host_join, _gj = _create_active_meeting_with_host_and_guest(client)

    with client.websocket_connect(f"/ws/meetings/{code}") as ws:
        ws.send_json(
            {
                "type": "authenticate",
                "session_token": host_join["session_token"],
                "audio_on": True,
                "video_on": False,
            }
        )
        auth_evt = ws.receive_json()
        assert auth_evt["type"] == "authenticated"
        assert auth_evt["participant_id"] == host_join["participant"]["id"]
        assert auth_evt["role"] == "host"
        assert isinstance(auth_evt["ice_servers"], list)

        state_evt = ws.receive_json()
        assert state_evt["type"] == "room_state"
        assert state_evt["meeting_code"] == code
        assert len(state_evt["participants"]) == 1
        assert state_evt["participants"][0]["video_on"] is False


def test_ws_2_invalid_authentication(client):
    code, _ht, _hj, _gj = _create_active_meeting_with_host_and_guest(client)

    # Wrong first message type
    with client.websocket_connect(f"/ws/meetings/{code}") as ws:
        ws.send_json({"type": "ping"})
        err = ws.receive_json()
        assert err["type"] == "error"
        assert err["code"] == "auth_required"

    # Bad session token
    with client.websocket_connect(f"/ws/meetings/{code}") as ws:
        ws.send_json({"type": "authenticate", "session_token": "not-a-valid-token"})
        err = ws.receive_json()
        assert err["type"] == "error"
        assert err["code"] == "unauthorized"


def test_ws_3_unauthorized_meeting_and_origin_check(client):
    code, host_token, host_join, _gj = _create_active_meeting_with_host_and_guest(client)

    # Disallowed origin rejected at handshake
    with pytest.raises(WebSocketDisconnect) as exc_info:
        with client.websocket_connect(
            f"/ws/meetings/{code}", headers={"origin": "https://evil.example.com"}
        ):
            pass
    assert exc_info.value.code == 1008

    # End meeting, then try authenticating WS
    client.post(
        f"/api/meetings/{code}/end", headers={"X-Host-Token": host_token}
    )
    with client.websocket_connect(f"/ws/meetings/{code}") as ws:
        ws.send_json(
            {"type": "authenticate", "session_token": host_join["session_token"]}
        )
        err = ws.receive_json()
        assert err["type"] == "error"
        assert err["code"] == "meeting_ended"


def test_ws_4_and_5_participant_join_and_leave_broadcast(client):
    code, _ht, host_join, guest_join = _create_active_meeting_with_host_and_guest(client)

    with client.websocket_connect(f"/ws/meetings/{code}") as host_ws:
        host_ws.send_json(
            {"type": "authenticate", "session_token": host_join["session_token"]}
        )
        assert host_ws.receive_json()["type"] == "authenticated"
        assert host_ws.receive_json()["type"] == "room_state"

        with client.websocket_connect(f"/ws/meetings/{code}") as guest_ws:
            guest_ws.send_json(
                {"type": "authenticate", "session_token": guest_join["session_token"]}
            )
            assert guest_ws.receive_json()["type"] == "authenticated"
            room_state = guest_ws.receive_json()
            assert len(room_state["participants"]) == 2

            joined_evt = host_ws.receive_json()
            assert joined_evt["type"] == "participant_joined"
            assert joined_evt["participant"]["participant_id"] == guest_join["participant"]["id"]
            assert joined_evt["participant"]["display_name"] == "Guest Maya"

        # Guest context exited -> immediate disconnect cleanup (grace=0 in fixture)
        left_evt = host_ws.receive_json()
        assert left_evt["type"] == "participant_left"
        assert left_evt["participant_id"] == guest_join["participant"]["id"]


def test_ws_6_and_7_offer_answer_and_ice_forwarding(client):
    code, _ht, host_join, guest_join = _create_active_meeting_with_host_and_guest(client)
    host_id = host_join["participant"]["id"]
    guest_id = guest_join["participant"]["id"]

    with client.websocket_connect(f"/ws/meetings/{code}") as host_ws:
        host_ws.send_json(
            {"type": "authenticate", "session_token": host_join["session_token"]}
        )
        host_ws.receive_json()
        host_ws.receive_json()

        with client.websocket_connect(f"/ws/meetings/{code}") as guest_ws:
            guest_ws.send_json(
                {"type": "authenticate", "session_token": guest_join["session_token"]}
            )
            guest_ws.receive_json()
            guest_ws.receive_json()
            host_ws.receive_json()  # participant_joined

            # Host sends SDP offer to guest (even if spoofed from_participant_id, server overwrites)
            host_ws.send_json(
                {
                    "type": "offer",
                    "target_participant_id": guest_id,
                    "from_participant_id": 999999,
                    "sdp": {"type": "offer", "sdp": "v=0 fake-offer"},
                }
            )
            relayed_offer = guest_ws.receive_json()
            assert relayed_offer["type"] == "offer"
            assert relayed_offer["from_participant_id"] == host_id
            assert relayed_offer["sdp"]["sdp"] == "v=0 fake-offer"

            # Guest sends SDP answer back to host
            guest_ws.send_json(
                {
                    "type": "answer",
                    "target_participant_id": host_id,
                    "sdp": {"type": "answer", "sdp": "v=0 fake-answer"},
                }
            )
            relayed_answer = host_ws.receive_json()
            assert relayed_answer["type"] == "answer"
            assert relayed_answer["from_participant_id"] == guest_id

            # Host sends ICE candidate to guest
            host_ws.send_json(
                {
                    "type": "ice_candidate",
                    "target_participant_id": guest_id,
                    "candidate": {"candidate": "candidate:1 1 udp 2122260223 127.0.0.1 5000 typ host"},
                }
            )
            relayed_ice = guest_ws.receive_json()
            assert relayed_ice["type"] == "ice_candidate"
            assert relayed_ice["from_participant_id"] == host_id


def test_ws_8_cross_room_signaling_rejection(client):
    code_a, _ht_a, host_a, _gj_a = _create_active_meeting_with_host_and_guest(client)
    code_b, _ht_b, host_b, _gj_b = _create_active_meeting_with_host_and_guest(client)

    with client.websocket_connect(f"/ws/meetings/{code_a}") as ws_a, client.websocket_connect(
        f"/ws/meetings/{code_b}"
    ) as ws_b:
        ws_a.send_json({"type": "authenticate", "session_token": host_a["session_token"]})
        ws_a.receive_json()
        ws_a.receive_json()

        ws_b.send_json({"type": "authenticate", "session_token": host_b["session_token"]})
        ws_b.receive_json()
        ws_b.receive_json()

        # Host A attempts to send an offer to Host B in Room B
        ws_a.send_json(
            {
                "type": "offer",
                "target_participant_id": host_b["participant"]["id"],
                "sdp": {"type": "offer", "sdp": "cross-room"},
            }
        )
        err = ws_a.receive_json()
        assert err["type"] == "error"
        assert err["code"] == "target_not_in_room"


def test_ws_9_and_10_guest_cannot_mute_all_or_remove(client):
    code, _ht, host_join, guest_join = _create_active_meeting_with_host_and_guest(client)
    host_id = host_join["participant"]["id"]

    with client.websocket_connect(f"/ws/meetings/{code}") as host_ws, client.websocket_connect(
        f"/ws/meetings/{code}"
    ) as guest_ws:
        host_ws.send_json({"type": "authenticate", "session_token": host_join["session_token"]})
        host_ws.receive_json()
        host_ws.receive_json()

        guest_ws.send_json({"type": "authenticate", "session_token": guest_join["session_token"]})
        guest_ws.receive_json()
        guest_ws.receive_json()
        host_ws.receive_json()

        guest_ws.send_json({"type": "mute_all"})
        e1 = guest_ws.receive_json()
        assert e1["type"] == "error"
        assert e1["code"] == "forbidden"

        guest_ws.send_json({"type": "remove_participant", "target_participant_id": host_id})
        e2 = guest_ws.receive_json()
        assert e2["type"] == "error"
        assert e2["code"] == "forbidden"


def test_ws_11_and_12_host_mute_all_and_remove_participant(client):
    code, _ht, host_join, guest_join = _create_active_meeting_with_host_and_guest(client)
    guest_id = guest_join["participant"]["id"]

    with client.websocket_connect(f"/ws/meetings/{code}") as host_ws, client.websocket_connect(
        f"/ws/meetings/{code}"
    ) as guest_ws:
        host_ws.send_json({"type": "authenticate", "session_token": host_join["session_token"]})
        host_ws.receive_json()
        host_ws.receive_json()

        guest_ws.send_json({"type": "authenticate", "session_token": guest_join["session_token"]})
        guest_ws.receive_json()
        guest_ws.receive_json()
        host_ws.receive_json()

        # Host issues mute_all
        host_ws.send_json({"type": "mute_all"})
        force_mute = guest_ws.receive_json()
        assert force_mute["type"] == "force_mute"

        guest_media = guest_ws.receive_json()
        assert guest_media["type"] == "media_state"
        assert guest_media["participant_id"] == guest_id
        assert guest_media["audio_on"] is False

        host_media = host_ws.receive_json()
        assert host_media["type"] == "media_state"
        assert host_media["audio_on"] is False

        # Host removes guest
        host_ws.send_json({"type": "remove_participant", "target_participant_id": guest_id})
        removed_notice = guest_ws.receive_json()
        assert removed_notice["type"] == "participant_removed"

        left_notice = host_ws.receive_json()
        assert left_notice["type"] == "participant_left"
        assert left_notice["participant_id"] == guest_id
        assert left_notice["reason"] == "removed"

    # Removed session token cannot reconnect
    with client.websocket_connect(f"/ws/meetings/{code}") as retry_ws:
        retry_ws.send_json({"type": "authenticate", "session_token": guest_join["session_token"]})
        err = retry_ws.receive_json()
        assert err["type"] == "error"
        assert err["code"] == "session_closed"


def test_ws_13_meeting_ended_broadcast_from_rest(client):
    code, host_token, host_join, guest_join = _create_active_meeting_with_host_and_guest(client)

    with client.websocket_connect(f"/ws/meetings/{code}") as host_ws, client.websocket_connect(
        f"/ws/meetings/{code}"
    ) as guest_ws:
        host_ws.send_json({"type": "authenticate", "session_token": host_join["session_token"]})
        host_ws.receive_json()
        host_ws.receive_json()

        guest_ws.send_json({"type": "authenticate", "session_token": guest_join["session_token"]})
        guest_ws.receive_json()
        guest_ws.receive_json()
        host_ws.receive_json()

        res = client.post(
            f"/api/meetings/{code}/end",
            headers={"X-Host-Token": host_token},
        )
        assert res.status_code == 200

        ended_host = host_ws.receive_json()
        ended_guest = guest_ws.receive_json()
        assert ended_host["type"] == "meeting_ended"
        assert ended_guest["type"] == "meeting_ended"
        assert code not in ws_manager.rooms


def test_ws_14_disconnect_cleanup_updates_sqlite(client):
    code, host_token, host_join, guest_join = _create_active_meeting_with_host_and_guest(client)

    with client.websocket_connect(f"/ws/meetings/{code}") as guest_ws:
        guest_ws.send_json(
            {"type": "authenticate", "session_token": guest_join["session_token"]}
        )
        assert guest_ws.receive_json()["type"] == "authenticated"
        assert guest_ws.receive_json()["type"] == "room_state"

    # After disconnect (grace=0 in fixture), guest session is marked left in SQLite
    plist = client.get(
        f"/api/meetings/{code}/participants",
        headers={"X-Host-Token": host_token},
    ).json()
    active_ids = [p["id"] for p in plist["items"]]
    assert guest_join["participant"]["id"] not in active_ids
    assert host_join["participant"]["id"] in active_ids
    assert code not in ws_manager.rooms


def test_ws_15_and_16_single_disconnect_keeps_meeting_active_when_other_remains(
    client, monkeypatch
):
    monkeypatch.setenv("WS_RECONNECT_GRACE_SECONDS", "0.08")
    monkeypatch.setenv("WS_EMPTY_MEETING_GRACE_SECONDS", "0.15")
    get_settings.cache_clear()

    code, host_token, host_join, guest_join = _create_active_meeting_with_host_and_guest(
        client
    )

    with client.websocket_connect(f"/ws/meetings/{code}") as guest_ws:
        guest_ws.send_json(
            {"type": "authenticate", "session_token": guest_join["session_token"]}
        )
        assert guest_ws.receive_json()["type"] == "authenticated"
        assert guest_ws.receive_json()["type"] == "room_state"

        # Host connects and then closes tab while guest remains connected
        with client.websocket_connect(f"/ws/meetings/{code}") as host_ws:
            host_ws.send_json(
                {"type": "authenticate", "session_token": host_join["session_token"]}
            )
            assert host_ws.receive_json()["type"] == "authenticated"
            assert host_ws.receive_json()["type"] == "room_state"
            assert guest_ws.receive_json()["type"] == "participant_joined"

        # Wait beyond both participant reconnect grace and empty-meeting grace
        time.sleep(0.35)
        left_evt = guest_ws.receive_json()
        assert left_evt["type"] == "participant_left"
        assert left_evt["participant_id"] == host_join["participant"]["id"]

        # Meeting must remain active because guest is still connected
        status_res = client.get(f"/api/meetings/{code}")
        assert status_res.status_code == 200
        assert status_res.json()["status"] == "active"

        # Verify host was removed from active participants list
        plist = client.get(
            f"/api/meetings/{code}/participants",
            headers={"X-Session-Token": guest_join["session_token"]},
        ).json()
        assert [p["id"] for p in plist["items"]] == [guest_join["participant"]["id"]]

        # Guest also still present; cleanup after test ends gracefully
        assert host_token


def test_ws_17_incognito_lone_host_disconnect_auto_ends_meeting_into_recent(
    client, monkeypatch
):
    monkeypatch.setenv("WS_RECONNECT_GRACE_SECONDS", "0.08")
    monkeypatch.setenv("WS_EMPTY_MEETING_GRACE_SECONDS", "0.2")
    get_settings.cache_clear()

    created = client.post(
        "/api/meetings/instant", json={"title": "Incognito Abandoned Room"}
    ).json()
    code = created["meeting_code"]
    host_token = created["host_token"]

    host_join = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Incognito Host"},
        headers={"X-Host-Token": host_token},
    ).json()

    with client.websocket_connect(f"/ws/meetings/{code}") as host_ws:
        host_ws.send_json(
            {"type": "authenticate", "session_token": host_join["session_token"]}
        )
        assert host_ws.receive_json()["type"] == "authenticated"
        assert host_ws.receive_json()["type"] == "room_state"

    # Wait past reconnect grace (0.08s) + empty-meeting grace (0.2s)
    time.sleep(0.45)

    lookup = client.get(f"/api/meetings/{code}").json()
    assert lookup["status"] == "completed"
    assert lookup["ended_at"] is not None

    upcoming_codes = [m["meeting_code"] for m in client.get("/api/meetings/upcoming").json()["items"]]
    recent_codes = [m["meeting_code"] for m in client.get("/api/meetings/recent").json()["items"]]
    assert code not in upcoming_codes
    assert code in recent_codes

    # Completed meeting rejects new joins
    rejoin = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Latecomer"}
    )
    assert rejoin.status_code == 409


def test_ws_18_reconnect_during_grace_cancels_automatic_termination(client, monkeypatch):
    monkeypatch.setenv("WS_RECONNECT_GRACE_SECONDS", "0.08")
    monkeypatch.setenv("WS_EMPTY_MEETING_GRACE_SECONDS", "0.3")
    get_settings.cache_clear()

    created = client.post(
        "/api/meetings/instant", json={"title": "Reconnect Cancel Room"}
    ).json()
    code = created["meeting_code"]
    host_token = created["host_token"]

    join1 = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Alex Morgan"},
        headers={"X-Host-Token": host_token},
    ).json()

    # Connect and disconnect
    with client.websocket_connect(f"/ws/meetings/{code}") as ws1:
        ws1.send_json({"type": "authenticate", "session_token": join1["session_token"]})
        assert ws1.receive_json()["type"] == "authenticated"
        assert ws1.receive_json()["type"] == "room_state"

    # Wait 0.15s: past participant grace (0.08s), inside empty-meeting grace (0.3s)
    time.sleep(0.15)
    assert client.get(f"/api/meetings/{code}").json()["status"] == "active"

    # A participant rejoins before the 0.3s timer expires
    join2 = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Rejoined Guest"}
    ).json()
    with client.websocket_connect(f"/ws/meetings/{code}") as ws2:
        ws2.send_json({"type": "authenticate", "session_token": join2["session_token"]})
        assert ws2.receive_json()["type"] == "authenticated"
        assert ws2.receive_json()["type"] == "room_state"

        # Wait well past original 0.3s empty grace while ws2 stays connected
        time.sleep(0.35)
        assert client.get(f"/api/meetings/{code}").json()["status"] == "active"


def test_ws_19_explicit_leave_and_explicit_end_behavior(client, monkeypatch):
    monkeypatch.setenv("WS_RECONNECT_GRACE_SECONDS", "0.05")
    monkeypatch.setenv("WS_EMPTY_MEETING_GRACE_SECONDS", "0.2")
    get_settings.cache_clear()

    # Part A: Last participant calls POST /leave explicitly -> auto-ends after grace
    created_a = client.post("/api/meetings/instant", json={"title": "Leave Empty"}).json()
    code_a = created_a["meeting_code"]
    host_a = client.post(
        f"/api/meetings/{code_a}/join",
        json={"display_name": "Host"},
        headers={"X-Host-Token": created_a["host_token"]},
    ).json()

    with client.websocket_connect(f"/ws/meetings/{code_a}") as ws_a:
        ws_a.send_json({"type": "authenticate", "session_token": host_a["session_token"]})
        assert ws_a.receive_json()["type"] == "authenticated"
        assert ws_a.receive_json()["type"] == "room_state"

        leave_res = client.post(
            f"/api/meetings/{code_a}/leave",
            headers={"X-Session-Token": host_a["session_token"]},
        )
        assert leave_res.status_code == 200

    time.sleep(0.35)
    assert client.get(f"/api/meetings/{code_a}").json()["status"] == "completed"

    # Part B: Explicit End Meeting for All ends immediately
    created_b = client.post("/api/meetings/instant", json={"title": "Explicit End"}).json()
    code_b = created_b["meeting_code"]
    end_res = client.post(
        f"/api/meetings/{code_b}/end",
        headers={"X-Host-Token": created_b["host_token"]},
    )
    assert end_res.status_code == 200
    assert end_res.json()["status"] == "completed"


def test_ws_20_multiple_meetings_isolated_and_scheduled_unaffected(
    client, monkeypatch
):
    monkeypatch.setenv("WS_RECONNECT_GRACE_SECONDS", "0.05")
    monkeypatch.setenv("WS_EMPTY_MEETING_GRACE_SECONDS", "0.2")
    get_settings.cache_clear()

    # Room A (will empty and auto-end)
    room_a = client.post("/api/meetings/instant", json={"title": "Room A"}).json()
    join_a = client.post(
        f"/api/meetings/{room_a['meeting_code']}/join",
        json={"display_name": "User A"},
        headers={"X-Host-Token": room_a["host_token"]},
    ).json()

    # Room B (stays occupied)
    room_b = client.post("/api/meetings/instant", json={"title": "Room B"}).json()
    join_b = client.post(
        f"/api/meetings/{room_b['meeting_code']}/join",
        json={"display_name": "User B"},
        headers={"X-Host-Token": room_b["host_token"]},
    ).json()

    # Scheduled meeting (not started)
    sched = client.post(
        "/api/meetings/schedule",
        json={
            "title": "Future Scheduled",
            "date": "2099-06-01",
            "time": "14:00",
            "timezone": "UTC",
            "duration_minutes": 30,
        },
    ).json()

    with client.websocket_connect(f"/ws/meetings/{room_b['meeting_code']}") as ws_b:
        ws_b.send_json({"type": "authenticate", "session_token": join_b["session_token"]})
        assert ws_b.receive_json()["type"] == "authenticated"
        assert ws_b.receive_json()["type"] == "room_state"

        with client.websocket_connect(f"/ws/meetings/{room_a['meeting_code']}") as ws_a:
            ws_a.send_json(
                {"type": "authenticate", "session_token": join_a["session_token"]}
            )
            assert ws_a.receive_json()["type"] == "authenticated"
            assert ws_a.receive_json()["type"] == "room_state"

        time.sleep(0.35)
        assert client.get(f"/api/meetings/{room_a['meeting_code']}").json()["status"] == "completed"
        assert client.get(f"/api/meetings/{room_b['meeting_code']}").json()["status"] == "active"
        assert client.get(f"/api/meetings/{sched['meeting_code']}").json()["status"] == "scheduled"


def test_ws_21_startup_reconciles_stale_active_and_preserves_scheduled(
    test_db_engine, db_session, monkeypatch
):
    from datetime import timedelta
    from sqlalchemy.orm import Session, sessionmaker
    from app.database import get_db
    from app.services.meeting_service import get_or_create_default_user

    TestingSessionLocal = sessionmaker(
        bind=test_db_engine, autocommit=False, autoflush=False, class_=Session
    )

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    monkeypatch.setenv("WS_EMPTY_MEETING_GRACE_SECONDS", "0.15")
    monkeypatch.setenv("WS_STALE_ACTIVE_MEETING_SECONDS", "60")
    get_settings.cache_clear()

    user = get_or_create_default_user(db_session)
    old_time = utc_now() - timedelta(minutes=10)

    # 1. Previously occupied active meeting orphaned by crash/restart
    occupied_m = Meeting(
        meeting_code="9001112221",
        host_id=user.id,
        title="Orphaned Occupied",
        description="",
        meeting_type="instant",
        scheduled_at=old_time,
        duration_minutes=40,
        timezone="UTC",
        status="active",
        started_at=old_time,
    )
    # 2. Old unjoined active meeting abandoned on pre-join before restart
    unjoined_old = Meeting(
        meeting_code="9001112222",
        host_id=user.id,
        title="Old Unjoined Prejoin",
        description="",
        meeting_type="instant",
        scheduled_at=old_time,
        duration_minutes=40,
        timezone="UTC",
        status="active",
        started_at=old_time,
    )
    # 3. Scheduled meeting (never started)
    future_sched = Meeting(
        meeting_code="9001112223",
        host_id=user.id,
        title="Future Unstarted",
        description="",
        meeting_type="scheduled",
        scheduled_at=utc_now() + timedelta(days=1),
        duration_minutes=40,
        timezone="UTC",
        status="scheduled",
    )
    db_session.add_all([occupied_m, unjoined_old, future_sched])
    db_session.commit()
    db_session.refresh(occupied_m)

    orphan_p = Participant(
        meeting_id=occupied_m.id,
        user_id=user.id,
        display_name="Orphan Host",
        role="host",
        joined_at=old_time,
        left_at=None,
        session_token_hash=hash_token("orphan-token-1"),
    )
    db_session.add(orphan_p)
    db_session.commit()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as tc:
            # Wait past startup grace (0.15s) for orphaned occupied meeting
            time.sleep(0.3)
            r1 = tc.get("/api/meetings/9001112221").json()
            r2 = tc.get("/api/meetings/9001112222").json()
            r3 = tc.get("/api/meetings/9001112223").json()
            assert r1["status"] == "completed"
            assert r1["ended_at"] is not None
            assert r2["status"] == "completed"
            assert r3["status"] == "scheduled"
    finally:
        app.dependency_overrides.clear()
