"""Zero-dependency password hashing, input validation, and HMAC-signed session tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from pathlib import Path
from typing import Any, Dict, Optional

PBKDF2_ITERATIONS = 120_000
DEFAULT_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60  # 7 days
USERNAME_RE = re.compile(r"^[A-Za-z0-9 _.-]{3,32}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _load_or_create_secret(secret_file: Optional[Path] = None) -> bytes:
    """Resolve signing key from MESHTALK_AUTH_SECRET or a persisted local secret file."""
    env_secret = os.environ.get("MESHTALK_AUTH_SECRET")
    if env_secret:
        return env_secret.encode("utf-8")

    path = secret_file or (Path(__file__).resolve().parent.parent / "data" / ".auth_secret")
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        stored = path.read_text(encoding="utf-8").strip()
        if stored:
            return stored.encode("utf-8")

    generated = secrets.token_hex(32)
    path.write_text(generated, encoding="utf-8")
    return generated.encode("utf-8")


AUTH_SECRET = _load_or_create_secret()


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode((data + padding).encode("ascii"))


def hash_password(password: str, salt_hex: Optional[str] = None) -> str:
    """Hash a password with PBKDF2-HMAC-SHA256 and a random 16-byte salt."""
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    derived = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        PBKDF2_ITERATIONS,
    )
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored PBKDF2 hash in constant time."""
    try:
        scheme, iter_str, salt_hex, expected_hex = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        salt = bytes.fromhex(salt_hex)
        derived = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt,
            iterations,
        )
        return hmac.compare_digest(derived.hex(), expected_hex)
    except Exception:
        return False


def validate_registration(username: str, email: str, password: str) -> Optional[str]:
    """Validate signup fields; returns an error message or None if valid."""
    clean_user = username.strip()
    clean_email = email.strip().lower()

    if not USERNAME_RE.match(clean_user):
        return "Username must be 3–32 characters (letters, numbers, spaces, ., _, or -)."
    if not EMAIL_RE.match(clean_email):
        return "Please enter a valid email address."
    if len(password) < 6:
        return "Password must be at least 6 characters long."
    if len(password) > 128:
        return "Password must be 128 characters or fewer."
    return None


def create_session_token(
    user_id: str,
    username: str,
    email: str,
    ttl_seconds: int = DEFAULT_TOKEN_TTL_SECONDS,
    secret: bytes = AUTH_SECRET,
) -> str:
    """Generate a compact HMAC-SHA256 signed session token (header.payload.signature)."""
    now = int(time.time())
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "MTK"}, separators=(",", ":")).encode("utf-8"))
    payload = _b64url_encode(
        json.dumps(
            {
                "sub": user_id,
                "username": username,
                "email": email,
                "iat": now,
                "exp": now + ttl_seconds,
            },
            separators=(",", ":"),
        ).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = _b64url_encode(hmac.new(secret, signing_input, hashlib.sha256).digest())
    return f"{header}.{payload}.{sig}"


def verify_session_token(token: str, secret: bytes = AUTH_SECRET) -> Optional[Dict[str, Any]]:
    """Validate token signature and expiry; returns payload dict or None."""
    if not token or token.count(".") != 2:
        return None
    try:
        header_b64, payload_b64, sig_b64 = token.split(".", 2)
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = _b64url_encode(hmac.new(secret, signing_input, hashlib.sha256).digest())
        if not hmac.compare_digest(sig_b64, expected_sig):
            return None

        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def extract_bearer_token(headers: Dict[str, str]) -> Optional[str]:
    """Extract Bearer token from lowercase HTTP request headers."""
    auth_header = headers.get("authorization", "").strip()
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip() or None
    return None
