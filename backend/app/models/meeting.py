from datetime import datetime, timezone
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.participant import Participant
    from app.models.user import User


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Meeting(Base):
    """Meeting entity supporting instant and scheduled sessions."""

    __tablename__ = "meetings"
    __table_args__ = (
        Index("ix_meetings_status_scheduled_at", "status", "scheduled_at"),
        Index("ix_meetings_status_ended_at", "status", "ended_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    meeting_code: Mapped[str] = mapped_column(
        String(16), unique=True, nullable=False, index=True
    )
    host_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    meeting_type: Mapped[str] = mapped_column(String(20), nullable=False)
    scheduled_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=40)
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC")
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="scheduled", index=True
    )
    host_video_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    participant_video_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    waiting_room_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    is_locked: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False
    )
    allow_participant_unmute: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    allow_participant_video: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    allow_participant_chat: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    allow_participant_rename: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    allow_participant_share: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True
    )
    host_token_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    started_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    ended_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    host: Mapped["User"] = relationship("User", back_populates="hosted_meetings")
    participants: Mapped[List["Participant"]] = relationship(
        "Participant",
        back_populates="meeting",
        cascade="all, delete-orphan",
    )
