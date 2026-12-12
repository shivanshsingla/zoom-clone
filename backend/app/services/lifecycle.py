from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Generator, List

from fastapi import FastAPI
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.meeting import Meeting
from app.models.participant import Participant
from app.schemas.common import ensure_utc
from app.utils.meeting_code import normalize_meeting_code


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


@contextmanager
def scoped_db_from_app(app: FastAPI) -> Generator[Session, None, None]:
    provider = app.dependency_overrides.get(get_db, get_db)
    gen = provider()
    db = next(gen)
    try:
        yield db
    finally:
        try:
            next(gen)
        except StopIteration:
            pass


def mark_participant_left_for_app(
    app: FastAPI, meeting_code: str, participant_id: int
) -> None:
    try:
        with scoped_db_from_app(app) as db:
            code = normalize_meeting_code(meeting_code)
            meeting = db.scalar(select(Meeting).where(Meeting.meeting_code == code))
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


def auto_end_empty_meeting_for_app(
    app: FastAPI,
    meeting_code: str,
    force_close_orphaned_participants: bool = False,
) -> bool:
    """
    Complete an active, previously occupied meeting when no active participants remain.
    Never modifies scheduled meetings or meetings that already ended.
    """
    try:
        with scoped_db_from_app(app) as db:
            code = normalize_meeting_code(meeting_code)
            meeting = db.scalar(select(Meeting).where(Meeting.meeting_code == code))
            if meeting is None or meeting.status != "active":
                return False

            total_participants = int(
                db.scalar(
                    select(func.count(Participant.id)).where(
                        Participant.meeting_id == meeting.id
                    )
                )
                or 0
            )
            if total_participants == 0:
                return False

            now = utc_now()
            active_participants = db.scalars(
                select(Participant).where(
                    Participant.meeting_id == meeting.id,
                    Participant.left_at.is_(None),
                )
            ).all()

            if active_participants:
                if not force_close_orphaned_participants:
                    return False
                for participant in active_participants:
                    participant.left_at = now

            meeting.status = "completed"
            meeting.ended_at = now
            db.commit()
            return True
    except Exception:
        return False


def reconcile_active_meetings_on_startup(
    app: FastAPI, stale_unjoined_seconds: float
) -> List[str]:
    """
    Inspect SQLite active meetings at backend boot:
    - Scheduled meetings are untouched.
    - Unjoined instant meetings older than stale_unjoined_seconds are completed.
    - Previously occupied active meetings are returned so startup grace timers
      can reap them if no participant reconnects.
    """
    occupied_codes: List[str] = []
    try:
        with scoped_db_from_app(app) as db:
            now = utc_now()
            active_meetings = db.scalars(
                select(Meeting).where(Meeting.status == "active")
            ).all()

            changed = False
            for meeting in active_meetings:
                participant_count = int(
                    db.scalar(
                        select(func.count(Participant.id)).where(
                            Participant.meeting_id == meeting.id
                        )
                    )
                    or 0
                )
                if participant_count > 0:
                    occupied_codes.append(meeting.meeting_code)
                else:
                    ref_time = ensure_utc(meeting.started_at or meeting.created_at)
                    if (
                        ref_time is not None
                        and (now - ref_time).total_seconds() >= stale_unjoined_seconds
                    ):
                        meeting.status = "completed"
                        meeting.ended_at = now
                        changed = True

            if changed:
                db.commit()
    except Exception:
        pass
    return occupied_codes
