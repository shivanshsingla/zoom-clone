"""Idempotent database seed script for Zoom Clone backend."""

from datetime import datetime, timedelta, timezone
from typing import Dict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessionLocal, init_db
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.services.meeting_service import get_or_create_default_user
from app.utils.security import hash_token


def seed_database(db: Session) -> Dict[str, int]:
    """
    Idempotently seed:
    - 1 default user (Alex Morgan)
    - 3 upcoming scheduled meetings (relative future UTC timestamps)
    - 3 completed meetings (relative past UTC timestamps)
    - Historical participant records for completed meetings

    Never overwrites or deletes existing user-created meetings.
    """
    host = get_or_create_default_user(db)
    now = datetime.now(timezone.utc).replace(second=0, microsecond=0)

    seed_meetings = [
        # 3 Upcoming Meetings
        {
            "meeting_code": "8421904312",
            "title": "Q3 Marketing Kickoff",
            "description": "Alignment on launch deliverables, creative assets, and timeline.",
            "meeting_type": "scheduled",
            "scheduled_at": now + timedelta(hours=2),
            "duration_minutes": 45,
            "timezone": "(GMT+5:30) India",
            "status": "scheduled",
            "host_video_enabled": True,
            "participant_video_enabled": True,
            "started_at": None,
            "ended_at": None,
            "seed_token": "seed-host-8421904312",
            "participants": [],
        },
        {
            "meeting_code": "9153842201",
            "title": "Engineering Architecture Sync",
            "description": "Review WebRTC signaling flow and SQLite schema migration plan.",
            "meeting_type": "scheduled",
            "scheduled_at": now + timedelta(days=1, hours=1),
            "duration_minutes": 30,
            "timezone": "(GMT+5:30) India",
            "status": "scheduled",
            "host_video_enabled": True,
            "participant_video_enabled": True,
            "started_at": None,
            "ended_at": None,
            "seed_token": "seed-host-9153842201",
            "participants": [],
        },
        {
            "meeting_code": "7304129984",
            "title": "Frontend Design Critique",
            "description": "Side-by-side comparison with Prism light and dark meeting room specs.",
            "meeting_type": "scheduled",
            "scheduled_at": now + timedelta(days=2, hours=3),
            "duration_minutes": 40,
            "timezone": "(GMT+5:30) India",
            "status": "scheduled",
            "host_video_enabled": False,
            "participant_video_enabled": False,
            "started_at": None,
            "ended_at": None,
            "seed_token": "seed-host-7304129984",
            "participants": [],
        },
        # 3 Completed Meetings
        {
            "meeting_code": "6192045581",
            "title": "Daily Product Standup",
            "description": "Morning check-in and blockers review.",
            "meeting_type": "scheduled",
            "scheduled_at": now - timedelta(hours=4),
            "duration_minutes": 25,
            "timezone": "(GMT+5:30) India",
            "status": "completed",
            "host_video_enabled": True,
            "participant_video_enabled": True,
            "started_at": now - timedelta(hours=4),
            "ended_at": now - timedelta(hours=3, minutes=35),
            "seed_token": "seed-host-6192045581",
            "participants": [
                ("Alex Morgan", "host", True),
                ("Lindsay Sanchez", "participant", False),
                ("Rocco Tapia", "participant", False),
            ],
        },
        {
            "meeting_code": "5048821930",
            "title": "Sprint Retrospective",
            "description": "What went well and action items for the upcoming release.",
            "meeting_type": "scheduled",
            "scheduled_at": now - timedelta(days=1, hours=2),
            "duration_minutes": 40,
            "timezone": "(GMT+5:30) India",
            "status": "completed",
            "host_video_enabled": True,
            "participant_video_enabled": True,
            "started_at": now - timedelta(days=1, hours=2),
            "ended_at": now - timedelta(days=1, hours=1, minutes=20),
            "seed_token": "seed-host-5048821930",
            "participants": [
                ("Alex Morgan", "host", True),
                ("Tara Malik", "participant", False),
                ("Mateo Russo", "participant", False),
            ],
        },
        {
            "meeting_code": "4829103745",
            "title": "Client Onboarding Walkthrough",
            "description": "Initial platform walkthrough and Q&A.",
            "meeting_type": "instant",
            "scheduled_at": now - timedelta(days=2, hours=5),
            "duration_minutes": 35,
            "timezone": "(GMT+5:30) India",
            "status": "completed",
            "host_video_enabled": True,
            "participant_video_enabled": True,
            "started_at": now - timedelta(days=2, hours=5),
            "ended_at": now - timedelta(days=2, hours=4, minutes=25),
            "seed_token": "seed-host-4829103745",
            "participants": [
                ("Alex Morgan", "host", True),
                ("Ida Gibson", "participant", False),
            ],
        },
    ]

    meetings_created = 0
    participants_created = 0

    for item in seed_meetings:
        existing = db.scalar(
            select(Meeting).where(Meeting.meeting_code == item["meeting_code"])
        )
        if existing is not None:
            continue

        meeting = Meeting(
            meeting_code=item["meeting_code"],
            host_id=host.id,
            title=item["title"],
            description=item["description"],
            meeting_type=item["meeting_type"],
            scheduled_at=item["scheduled_at"],
            duration_minutes=item["duration_minutes"],
            timezone=item["timezone"],
            status=item["status"],
            host_video_enabled=item["host_video_enabled"],
            participant_video_enabled=item["participant_video_enabled"],
            host_token_hash=hash_token(item["seed_token"]),
            created_at=now,
            started_at=item["started_at"],
            ended_at=item["ended_at"],
        )
        db.add(meeting)
        db.flush()
        meetings_created += 1

        for idx, (display_name, role, is_host_user) in enumerate(item["participants"]):
            p = Participant(
                meeting_id=meeting.id,
                user_id=host.id if is_host_user else None,
                display_name=display_name,
                role=role,
                joined_at=item["started_at"] + timedelta(minutes=idx),
                left_at=item["ended_at"],
                session_token_hash=hash_token(
                    f"seed-session-{item['meeting_code']}-{idx}"
                ),
            )
            db.add(p)
            participants_created += 1

    db.commit()
    return {
        "user_id": host.id,
        "meetings_created": meetings_created,
        "participants_created": participants_created,
    }


def main() -> None:
    init_db()
    db = SessionLocal()
    try:
        summary = seed_database(db)
        print(
            f"Seed complete: user_id={summary['user_id']}, "
            f"meetings_created={summary['meetings_created']}, "
            f"participants_created={summary['participants_created']}"
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()
