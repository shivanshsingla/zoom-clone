import hashlib
import hmac
import secrets
from typing import Optional

from app.config import get_settings


def generate_opaque_token() -> str:
    """Generate a URL-safe random opaque credential."""
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    """Compute an HMAC-SHA256 digest of an opaque token for storage."""
    secret = get_settings().app_secret_key.encode("utf-8")
    return hmac.new(secret, token.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_token(plain_token: Optional[str], stored_hash: Optional[str]) -> bool:
    """Constant-time verification of an opaque token against its stored hash."""
    if not plain_token or not stored_hash:
        return False
    candidate_hash = hash_token(plain_token)
    return hmac.compare_digest(candidate_hash, stored_hash)


def extract_bearer_or_header(
    header_token: Optional[str], authorization: Optional[str]
) -> Optional[str]:
    """Extract credential from a custom header or Authorization: Bearer header."""
    if header_token and header_token.strip():
        return header_token.strip()
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
        if token:
            return token
    return None
