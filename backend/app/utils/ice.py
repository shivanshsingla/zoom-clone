import base64
import hashlib
import hmac
import time
from typing import Any, Dict, List

from app.config import get_settings


def build_ice_servers_for_participant(participant_label: str = "guest") -> List[Dict[str, Any]]:
    """
    Build ICE server entries (STUN + optional TURN) from server environment config.

    If WEBRTC_TURN_SHARED_SECRET is set, mints short-lived coturn REST credentials
    using HMAC-SHA1 so permanent TURN secrets never leave the backend.
    """
    settings = get_settings()
    servers: List[Dict[str, Any]] = []

    if settings.stun_urls:
        servers.append(
            {
                "urls": settings.stun_urls[0]
                if len(settings.stun_urls) == 1
                else settings.stun_urls
            }
        )

    if settings.turn_urls:
        turn_entry: Dict[str, Any] = {
            "urls": settings.turn_urls[0]
            if len(settings.turn_urls) == 1
            else settings.turn_urls
        }
        if settings.turn_shared_secret:
            expiry = int(time.time()) + max(60, settings.turn_ttl_seconds)
            username = f"{expiry}:{participant_label}"
            digest = hmac.new(
                settings.turn_shared_secret.encode("utf-8"),
                username.encode("utf-8"),
                hashlib.sha1,
            ).digest()
            credential = base64.b64encode(digest).decode("utf-8")
            turn_entry["username"] = username
            turn_entry["credential"] = credential
        elif settings.turn_username and settings.turn_credential:
            turn_entry["username"] = settings.turn_username
            turn_entry["credential"] = settings.turn_credential

        servers.append(turn_entry)

    return servers
