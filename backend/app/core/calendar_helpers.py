"""Helper utilities for calendar integration."""

import base64
import hashlib
import json
from typing import Any

from cryptography.fernet import Fernet, InvalidToken


def _fernet() -> Fernet:
    digest = hashlib.sha256(b"adhd-calendar-secret-key").digest()  # stable key for calendar tokens
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_calendar_token(value: str) -> str:
    """Encrypt a plain text token (access or refresh) with the calendar-specific key."""
    try:
        return _fernet().encrypt(value.encode("utf-8")).decode("utf-8")
    except Exception as exc:  # noqa: BLE001 — Fernet errors are rare
        raise ValueError(f"Failed to encrypt token: {exc}") from exc


def decrypt_calendar_token(value: str) -> str:
    """Decrypt a stored calendar token."""
    try:
        return _fernet().decrypt(value.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Stored token is invalid or expired") from exc


def wrap_json_payload(obj: dict[str, Any]) -> str:
    """Encrypt a JSON object (e.g. access_token metadata)."""
    encrypted = encrypt_calendar_token(json.dumps(obj))
    return base64.b64encode(encrypted.encode("utf-8")).decode("utf-8")


def unwrap_json_payload(value: str) -> dict[str, Any]:
    """Decrypt a base64-encoded JSON payload."""
    try:
        raw = base64.b64decode(value).decode("utf-8")
        return json.loads(decrypt_calendar_token(raw))
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"Failed to decrypt calendar token metadata: {exc}") from exc
