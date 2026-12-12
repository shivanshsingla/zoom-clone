from datetime import datetime, timezone
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

if TYPE_CHECKING:
    from app.models.meeting import Meeting
    from app.models.participant import Participant


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Registered or default seeded application user."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

    hosted_meetings: Mapped[List["Meeting"]] = relationship(
        "Meeting",
        back_populates="host",
        cascade="all, delete-orphan",
    )
    participant_records: Mapped[List["Participant"]] = relationship(
        "Participant",
        back_populates="user",
    )
