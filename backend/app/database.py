from typing import Generator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    """SQLAlchemy 2.0 declarative base class."""


def _is_sqlite(url: str) -> bool:
    return url.startswith("sqlite")


def create_db_engine(database_url: str) -> Engine:
    connect_args = {"check_same_thread": False} if _is_sqlite(database_url) else {}
    db_engine = create_engine(database_url, connect_args=connect_args, future=True)

    if _is_sqlite(database_url):

        @event.listens_for(db_engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return db_engine


settings = get_settings()
engine = create_db_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, class_=Session)


def _ensure_additive_columns(target_engine: Engine) -> None:
    """Safely add new columns to pre-existing SQLite tables without data loss."""
    inspector = inspect(target_engine)
    additive_specs = {
        "meetings": [
            ("waiting_room_enabled", "BOOLEAN NOT NULL DEFAULT 0"),
            ("is_locked", "BOOLEAN NOT NULL DEFAULT 0"),
            ("allow_participant_unmute", "BOOLEAN NOT NULL DEFAULT 1"),
            ("allow_participant_video", "BOOLEAN NOT NULL DEFAULT 1"),
            ("allow_participant_chat", "BOOLEAN NOT NULL DEFAULT 1"),
            ("allow_participant_rename", "BOOLEAN NOT NULL DEFAULT 1"),
            ("allow_participant_share", "BOOLEAN NOT NULL DEFAULT 1"),
        ],
        "participants": [
            ("admitted", "BOOLEAN NOT NULL DEFAULT 1"),
        ],
    }

    with target_engine.begin() as conn:
        for table_name, columns in additive_specs.items():
            if not inspector.has_table(table_name):
                continue
            existing = {col["name"] for col in inspector.get_columns(table_name)}
            for col_name, col_def in columns:
                if col_name not in existing:
                    conn.execute(
                        text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")
                    )


def init_db(target_engine: Engine = engine) -> None:
    """Create all database tables if they do not exist and apply additive columns."""
    import app.models  # noqa: F401

    Base.metadata.create_all(bind=target_engine)
    _ensure_additive_columns(target_engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLAlchemy session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
