import os
from functools import lru_cache
from typing import List

from dotenv import load_dotenv

load_dotenv()


class Settings:
    """Environment-driven application configuration."""

    def __init__(self) -> None:
        self.app_name: str = os.getenv("APP_NAME", "Zoom Clone API")
        self.app_env: str = os.getenv("APP_ENV", "development")
        self.app_secret_key: str = os.getenv(
            "APP_SECRET_KEY", "dev-only-secret-change-in-production"
        )
        self.database_url: str = os.getenv("DATABASE_URL", "sqlite:///./zoom_clone.db")
        raw_origins = os.getenv(
            "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
        )
        self.cors_origins: List[str] = [
            o.strip() for o in raw_origins.split(",") if o.strip()
        ]
        self.frontend_base_url: str = os.getenv(
            "FRONTEND_BASE_URL", "http://127.0.0.1:3000"
        ).rstrip("/")

        # WebRTC ICE (STUN / TURN) configuration
        self.stun_urls: List[str] = [
            u.strip()
            for u in os.getenv("WEBRTC_STUN_URLS", "stun:stun.l.google.com:19302").split(",")
            if u.strip()
        ]
        self.turn_urls: List[str] = [
            u.strip()
            for u in os.getenv("WEBRTC_TURN_URLS", "").split(",")
            if u.strip()
        ]
        self.turn_username: str = os.getenv("WEBRTC_TURN_USERNAME", "")
        self.turn_credential: str = os.getenv("WEBRTC_TURN_CREDENTIAL", "")
        self.turn_shared_secret: str = os.getenv("WEBRTC_TURN_SHARED_SECRET", "")
        self.turn_ttl_seconds: int = int(os.getenv("WEBRTC_TURN_TTL_SECONDS", "3600"))

        # WebSocket signaling configuration
        self.ws_auth_timeout_seconds: float = float(
            os.getenv("WS_AUTH_TIMEOUT_SECONDS", "10")
        )
        self.ws_reconnect_grace_seconds: float = float(
            os.getenv("WS_RECONNECT_GRACE_SECONDS", "2.5")
        )
        self.ws_empty_meeting_grace_seconds: float = float(
            os.getenv("WS_EMPTY_MEETING_GRACE_SECONDS", "30")
        )
        self.ws_stale_active_meeting_seconds: float = float(
            os.getenv("WS_STALE_ACTIVE_MEETING_SECONDS", "1800")
        )
        self.ws_max_message_bytes: int = int(
            os.getenv("WS_MAX_MESSAGE_BYTES", "65536")
        )


@lru_cache()
def get_settings() -> Settings:
    return Settings()
