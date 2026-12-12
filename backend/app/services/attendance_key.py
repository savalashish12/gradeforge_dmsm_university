"""Daily attendance key service (Phase 10).

The plaintext key is shown on screen once at session start and NEVER stored —
only its SHA-256 hash lives in `attendance_sessions.key_hash`.
"""

import hashlib
import hmac
import secrets
import string

ALPHABET = string.ascii_uppercase + string.digits
KEY_LENGTH = 6


def generate_key(length: int = KEY_LENGTH) -> str:
    """Cryptographically random key, e.g. 'K7Q2XA'. Ambiguous chars kept —
    teachers read it off a projector, students type it fast."""
    return "".join(secrets.choice(ALPHABET) for _ in range(length))


def hash_key(key: str) -> str:
    """SHA-256 hex digest of the upper-cased key (case-insensitive marking)."""
    return hashlib.sha256(key.strip().upper().encode("utf-8")).hexdigest()


def verify_key(key: str, key_hash: str) -> bool:
    """Constant-time compare of a candidate key against the stored hash."""
    if not key or not key_hash:
        return False
    return hmac.compare_digest(hash_key(key), key_hash)
