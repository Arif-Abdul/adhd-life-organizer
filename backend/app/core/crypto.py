"""Encryption helpers for sensitive values stored at rest."""

import base64
import hashlib

from cryptography.fernet import Fernet, InvalidToken

from backend.app.core.config import settings


class SecretDecryptionError(Exception):
    """Raised when a stored secret cannot be decrypted with the current key."""


def _fernet() -> Fernet:
    digest = hashlib.sha256(settings.secret_key.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode("utf-8")).decode("utf-8")


def decrypt_secret(value: str) -> str:
    try:
        return _fernet().decrypt(value.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise SecretDecryptionError("Stored secret could not be decrypted") from exc
