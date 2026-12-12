import pytest
from starlette.websockets import WebSocketDisconnect

from app.config import get_settings
from app.services.ws_manager import ws_manager


@pytest.fixture(autouse=True)
def reset_ws_state(monkeypatch):
    monkeypatch.setenv("WS_RECONNECT_GRACE_SECONDS", "0")
    get_settings.cache_clear()
    ws_manager.rooms.clear()
    for t in list(ws_manager.pending_disconnects.values()):
        if not t.done():
            t.cancel()
    ws_manager.pending_disconnects.clear()
    yield
    ws_manager.rooms.clear()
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
