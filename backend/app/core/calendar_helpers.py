"""Helper utilities for calendar integration."""

import json
from typing import Any

from backend.app.core.crypto import decrypt_secret, encrypt_secret


def wrap_json_payload(obj: dict[str, Any]) -> str:
    """Encrypt a JSON object (e.g. token metadata) with the application secret key."""
    return encrypt_secret(json.dumps(obj))


def unwrap_json_payload(value: str) -> dict[str, Any]:
    """Decrypt a stored JSON payload produced by :func:`wrap_json_payload`."""
    try:
        return json.loads(decrypt_secret(value))
    except Exception as exc:  # noqa: BLE001 — decryption failures surface as ValueError
        raise ValueError(f"Failed to decrypt calendar token metadata: {exc}") from exc
