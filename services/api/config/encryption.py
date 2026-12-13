"""Application-level envelope encryption.

The environment supplies one or more URL-safe base64 Fernet keys. The first key
encrypts new values; any earlier key still decrypts, so rotation is a matter of
prepending a new key. A missing or malformed key is a hard error: there is no
fallback to plaintext.
"""

from __future__ import annotations

import base64
import binascii
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken, MultiFernet
from django.conf import settings


class EncryptionConfigurationError(RuntimeError):
    pass


class DecryptionError(RuntimeError):
    pass


def _parse_keys(raw: str) -> list[bytes]:
    keys = [part.strip() for part in raw.split(",") if part.strip()]
    if not keys:
        raise EncryptionConfigurationError(
            "FIELD_ENCRYPTION_KEY is not set. Envelope encryption is required."
        )
    parsed: list[bytes] = []
    for key in keys:
        try:
            decoded = base64.urlsafe_b64decode(key.encode())
        except (binascii.Error, ValueError) as error:
            raise EncryptionConfigurationError(
                "FIELD_ENCRYPTION_KEY is not valid base64."
            ) from error
        if len(decoded) != 32:
            raise EncryptionConfigurationError(
                "Each FIELD_ENCRYPTION_KEY must decode to exactly 32 bytes."
            )
        parsed.append(key.encode())
    return parsed


@lru_cache(maxsize=8)
def _fernet_for(raw: str) -> MultiFernet:
    keys = _parse_keys(raw)
    return MultiFernet([Fernet(key) for key in keys])


def get_fernet() -> MultiFernet:
    raw = getattr(settings, "FIELD_ENCRYPTION_KEY", "") or ""
    if not raw.strip():
        raise EncryptionConfigurationError(
            "FIELD_ENCRYPTION_KEY is not set. Envelope encryption is required."
        )
    return _fernet_for(raw.strip())


def encrypt_bytes(plaintext: bytes) -> bytes:
    """Encrypt with the primary (first) key."""
    if not isinstance(plaintext, bytes):
        raise TypeError("encrypt_bytes expects bytes")
    return get_fernet().encrypt(plaintext)


def decrypt_bytes(ciphertext: bytes) -> bytes:
    try:
        return get_fernet().decrypt(ciphertext)
    except InvalidToken as error:
        raise DecryptionError(
            "The value could not be decrypted with the configured key."
        ) from error


def encrypt_text(value: str) -> str:
    return encrypt_bytes(value.encode("utf-8")).decode("ascii")


def decrypt_text(value: str) -> str:
    if value == "":
        return ""
    return decrypt_bytes(value.encode("ascii")).decode("utf-8")


def reset_encryption_cache() -> None:
    """Clear the cached MultiFernet. Tests call this after changing the key."""
    _fernet_for.cache_clear()
