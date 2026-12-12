import re
import secrets

MEETING_CODE_REGEX = re.compile(r"^[0-9]{9,11}$")


def generate_meeting_code() -> str:
    """Generate a cryptographically random 10-digit meeting code (first digit 1-9)."""
    first_digit = str(secrets.randbelow(9) + 1)
    remaining = "".join(str(secrets.randbelow(10)) for _ in range(9))
    return f"{first_digit}{remaining}"


def normalize_meeting_code(raw: str) -> str:
    """Strip whitespace and hyphens from a public meeting code."""
    return re.sub(r"[\s\-]", "", str(raw or "").strip())


def is_valid_meeting_code(code: str) -> bool:
    """Return True if normalized code is 9 to 11 digits."""
    return bool(MEETING_CODE_REGEX.match(code))


def format_meeting_code(code: str) -> str:
    """Format a 10-digit code into Zoom-style 3-3-4 groups."""
    digits = re.sub(r"\D", "", code or "")
    if len(digits) == 10:
        return f"{digits[:3]} {digits[3:6]} {digits[6:]}"
    if len(digits) == 11:
        return f"{digits[:3]} {digits[3:7]} {digits[7:]}"
    if len(digits) == 9:
        return f"{digits[:3]} {digits[3:6]} {digits[6:]}"
    return digits
