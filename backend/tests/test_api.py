from datetime import datetime, timedelta, timezone

from sqlalchemy import select, text
from sqlalchemy.orm import Session, sessionmaker

from app.database import create_db_engine, init_db
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.models.user import User
from seed import seed_database


def test_1_health_endpoint(client):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"


def test_2_default_user_retrieval(client):
    res = client.get("/api/users/me")
    assert res.status_code == 200
    data = res.json()
    assert data["name"] == "Alex Morgan"
    assert data["email"] == "alex.morgan@example.com"
    assert isinstance(data["id"], int)


def test_3_instant_meeting_creation(client):
    res = client.post(
        "/api/meetings/instant",
        json={"title": "Quick Sync", "host_video_enabled": True},
    )
    assert res.status_code == 201
    data = res.json()
    assert len(data["meeting_code"]) == 10
    assert data["meeting_code"].isdigit()
    assert data["title"] == "Quick Sync"
    assert data["meeting_type"] == "instant"
    assert data["status"] == "active"
    assert data["host_token"]
    assert data["invite_url"].endswith(f"/join/{data['meeting_code']}")


def test_4_unique_meeting_code_generation(client):
    codes = set()
    for _ in range(15):
        res = client.post("/api/meetings/instant", json={})
        assert res.status_code == 201
        codes.add(res.json()["meeting_code"])
    assert len(codes) == 15


def test_5_scheduled_meeting_creation(client):
    future_dt = (datetime.now(timezone.utc) + timedelta(hours=3)).isoformat()
    res = client.post(
        "/api/meetings/schedule",
        json={
            "title": "Architecture Review",
            "description": "Discuss FastAPI and SQLite schema",
            "scheduled_at": future_dt,
            "duration_minutes": 45,
            "timezone": "(GMT+5:30) India",
            "host_video_enabled": True,
            "participant_video_enabled": False,
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["title"] == "Architecture Review"
    assert data["meeting_type"] == "scheduled"
    assert data["status"] == "scheduled"
    assert data["duration_minutes"] == 45
    assert data["host_token"]
    assert len(data["meeting_code"]) == 10


def test_6_invalid_scheduling_input(client):
    past_dt = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()

    # Empty title
    r1 = client.post(
        "/api/meetings/schedule",
        json={
            "title": "   ",
            "scheduled_at": (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat(),
            "duration_minutes": 30,
        },
    )
    assert r1.status_code == 422

    # Past date
    r2 = client.post(
        "/api/meetings/schedule",
        json={"title": "Past Meeting", "scheduled_at": past_dt, "duration_minutes": 30},
    )
    assert r2.status_code == 422

    # Invalid duration
    r3 = client.post(
        "/api/meetings/schedule",
        json={
            "title": "Zero Duration",
            "scheduled_at": (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat(),
            "duration_minutes": 0,
        },
    )
    assert r3.status_code == 422

    # Invalid date format
    r4 = client.post(
        "/api/meetings/schedule",
        json={
            "title": "Bad Date",
            "date": "not-a-date",
            "time": "14:00",
            "duration_minutes": 30,
        },
    )
    assert r4.status_code == 422


def test_7_upcoming_meeting_retrieval(client):
    t1 = (datetime.now(timezone.utc) + timedelta(hours=5)).isoformat()
    t2 = (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat()
    client.post("/api/meetings/schedule", json={"title": "Later", "scheduled_at": t1})
    client.post("/api/meetings/schedule", json={"title": "Sooner", "scheduled_at": t2})

    res = client.get("/api/meetings/upcoming")
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) == 2
    assert items[0]["title"] == "Sooner"
    assert items[1]["title"] == "Later"


def test_8_recent_meeting_retrieval(client):
    created = client.post("/api/meetings/instant", json={"title": "Finished Sync"}).json()
    end_res = client.post(
        f"/api/meetings/{created['meeting_code']}/end",
        headers={"X-Host-Token": created["host_token"]},
    )
    assert end_res.status_code == 200

    res = client.get("/api/meetings/recent")
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) == 1
    assert items[0]["meeting_code"] == created["meeting_code"]
    assert items[0]["status"] == "completed"


def test_9_valid_meeting_lookup(client):
    created = client.post("/api/meetings/instant", json={"title": "Lookup Test"}).json()
    res = client.get(f"/api/meetings/{created['meeting_code']}")
    assert res.status_code == 200
    body = res.json()
    assert body["meeting_code"] == created["meeting_code"]
    assert "host_token" not in body
    assert "host_token_hash" not in body


def test_10_invalid_meeting_lookup(client):
    # Invalid format
    r_bad = client.get("/api/meetings/not-valid-code")
    assert r_bad.status_code == 400

    # Valid format but nonexistent
    r_missing = client.get("/api/meetings/9999999999")
    assert r_missing.status_code == 404


def test_11_participant_joining_and_not_exposed_tokens(client):
    created = client.post("/api/meetings/instant", json={"title": "Room A"}).json()
    code = created["meeting_code"]

    # Empty display name rejected
    bad_join = client.post(f"/api/meetings/{code}/join", json={"display_name": "   "})
    assert bad_join.status_code == 422

    # Guest joins (even if passing role=host, server must force participant)
    join_res = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Guest Jane", "role": "host"},
    )
    assert join_res.status_code == 201
    join_data = join_res.json()
    assert join_data["participant"]["role"] == "participant"
    assert join_data["participant"]["display_name"] == "Guest Jane"
    assert join_data["session_token"]

    # Authorized participant can list active participants without session credentials
    list_res = client.get(
        f"/api/meetings/{code}/participants",
        headers={"X-Session-Token": join_data["session_token"]},
    )
    assert list_res.status_code == 200
    p_items = list_res.json()["items"]
    assert len(p_items) == 1
    assert "session_token" not in p_items[0]
    assert "session_token_hash" not in p_items[0]

    # Unauthorized caller cannot list participants
    unauth = client.get(f"/api/meetings/{code}/participants")
    assert unauth.status_code == 403


def test_12_participant_leaving(client):
    created = client.post("/api/meetings/instant", json={"title": "Room B"}).json()
    code = created["meeting_code"]
    join_data = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Bob"}
    ).json()

    leave_res = client.post(
        f"/api/meetings/{code}/leave",
        headers={"X-Session-Token": join_data["session_token"]},
    )
    assert leave_res.status_code == 200
    assert leave_res.json()["status"] == "left"
    assert leave_res.json()["participant"]["left_at"] is not None

    # Host verifies active participant list is now empty
    plist = client.get(
        f"/api/meetings/{code}/participants",
        headers={"X-Host-Token": created["host_token"]},
    )
    assert plist.status_code == 200
    assert plist.json()["total"] == 0


def test_13_host_ending_meeting(client):
    created = client.post("/api/meetings/instant", json={"title": "Host End"}).json()
    code = created["meeting_code"]
    guest = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Participant 1"}
    ).json()

    end_res = client.post(
        f"/api/meetings/{code}/end",
        headers={"X-Host-Token": created["host_token"]},
    )
    assert end_res.status_code == 200
    body = end_res.json()
    assert body["status"] == "completed"
    assert body["ended_at"] is not None

    # Active session should now be closed; guest token is no longer active
    plist = client.get(
        f"/api/meetings/{code}/participants",
        headers={"X-Session-Token": guest["session_token"]},
    )
    assert plist.status_code == 403


def test_14_guest_attempting_to_end_meeting(client):
    created = client.post("/api/meetings/instant", json={"title": "Protected"}).json()
    code = created["meeting_code"]
    guest = client.post(
        f"/api/meetings/{code}/join",
        json={"display_name": "Sneaky Guest", "role": "host"},
    ).json()

    # Guest passes their session token or no token as X-Host-Token
    r1 = client.post(f"/api/meetings/{code}/end")
    assert r1.status_code == 403

    r2 = client.post(
        f"/api/meetings/{code}/end",
        headers={"X-Host-Token": guest["session_token"]},
    )
    assert r2.status_code == 403

    # Verify meeting is still active
    status_check = client.get(f"/api/meetings/{code}")
    assert status_check.json()["status"] == "active"


def test_15_joining_completed_or_unstarted_meeting(client):
    # Completed meeting rejected with 409
    created = client.post("/api/meetings/instant", json={"title": "Closed"}).json()
    code = created["meeting_code"]
    client.post(
        f"/api/meetings/{code}/end",
        headers={"X-Host-Token": created["host_token"]},
    )
    r_completed = client.post(
        f"/api/meetings/{code}/join", json={"display_name": "Late Joiner"}
    )
    assert r_completed.status_code == 409

    # Scheduled unstarted meeting returns clear 409 until host starts it
    future_dt = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
    sched = client.post(
        "/api/meetings/schedule",
        json={"title": "Not Started Yet", "scheduled_at": future_dt},
    ).json()
    r_unstarted = client.post(
        f"/api/meetings/{sched['meeting_code']}/join",
        json={"display_name": "Early Guest"},
    )
    assert r_unstarted.status_code == 409
    assert "not started" in r_unstarted.json()["detail"].lower()

    # Host starts it, then guest can join
    start_res = client.post(
        f"/api/meetings/{sched['meeting_code']}/start",
        headers={"X-Host-Token": sched["host_token"]},
    )
    assert start_res.status_code == 200
    assert start_res.json()["status"] == "active"

    r_now = client.post(
        f"/api/meetings/{sched['meeting_code']}/join",
        json={"display_name": "Guest After Start"},
    )
    assert r_now.status_code == 201


def test_16_database_persistence_across_engines(tmp_path):
    db_file = tmp_path / "persistent.db"
    url = f"sqlite:///{db_file}"

    engine1 = create_db_engine(url)
    init_db(engine1)
    Session1 = sessionmaker(bind=engine1, autocommit=False, autoflush=False, class_=Session)
    with Session1() as s1:
        fk_enabled = s1.execute(text("PRAGMA foreign_keys")).scalar()
        assert fk_enabled == 1
        seed_database(s1)
    engine1.dispose()

    engine2 = create_db_engine(url)
    Session2 = sessionmaker(bind=engine2, autocommit=False, autoflush=False, class_=Session)
    with Session2() as s2:
        meetings = s2.scalars(select(Meeting)).all()
        assert len(meetings) == 6
    engine2.dispose()


def test_17_seed_script_idempotency(db_session):
    first = seed_database(db_session)
    assert first["meetings_created"] == 6
    assert first["participants_created"] == 8

    # Run seed again — must create zero duplicates
    second = seed_database(db_session)
    assert second["meetings_created"] == 0
    assert second["participants_created"] == 0

    users = db_session.scalars(select(User)).all()
    meetings = db_session.scalars(select(Meeting)).all()
    participants = db_session.scalars(select(Participant)).all()
    assert len(users) == 1
    assert len(meetings) == 6
    assert len(participants) == 8


def test_18_update_and_delete_scheduled_meeting(client):
    future_dt = (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat()
    sched = client.post(
        "/api/meetings/schedule",
        json={"title": "Original Topic", "scheduled_at": future_dt},
    ).json()
    code = sched["meeting_code"]

    # Unauthorized update fails
    r_unauth = client.put(f"/api/meetings/{code}", json={"title": "Hacked"})
    assert r_unauth.status_code == 403

    # Authorized update succeeds
    r_ok = client.put(
        f"/api/meetings/{code}",
        json={"title": "Updated Topic", "duration_minutes": 60},
        headers={"X-Host-Token": sched["host_token"]},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["title"] == "Updated Topic"
    assert r_ok.json()["duration_minutes"] == 60

    # Authorized delete removes meeting
    r_del = client.delete(
        f"/api/meetings/{code}",
        headers={"X-Host-Token": sched["host_token"]},
    )
    assert r_del.status_code == 200
    assert client.get(f"/api/meetings/{code}").status_code == 404
