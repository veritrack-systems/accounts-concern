"""Private object storage with application-level envelope encryption.

Two backends:

* ``S3ObjectStore`` — Cloudflare R2 (or any S3-compatible service). The bucket
  is private, server-side encryption is requested on every put, and the
  application also encrypts the bytes with a per-file data key before upload.
* ``InMemoryObjectStore`` / ``LocalPrivateObjectStore`` — for development and
  tests. No bucket, no account, no network.

The stored object is ciphertext. A download therefore streams through the API,
which decrypts after checking the caller's authorisation. The download URL
carries a short-lived signed token (five minutes or less); the underlying R2
fetch uses a presigned URL that is never shown to the browser.
"""

from __future__ import annotations

import hashlib
import os
import secrets
from abc import ABC, abstractmethod

from django.conf import settings
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner

from config import encryption

ALLOWED_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/tiff",
    "text/csv",
    "text/plain",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
    "application/vnd.oasis.opendocument.spreadsheet",
    "application/vnd.oasis.opendocument.text",
}

# A small magic-number check so a renamed executable does not slip through as
# PDF or an image. It is a file-type hook, not a substitute for ClamAV.
_MAGIC = {
    b"%PDF": {"application/pdf"},
    b"\x89PNG\r\n\x1a\n": {"image/png"},
    b"\xff\xd8\xff": {"image/jpeg"},
    b"PK\x03\x04": {
        "application/zip",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.oasis.opendocument.spreadsheet",
        "application/vnd.oasis.opendocument.text",
    },
    b"\xd0\xcf\x11\xe0": {"application/msword", "application/vnd.ms-excel"},
}


class UploadRejected(Exception):
    def __init__(self, message: str, *, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def validate_upload(*, filename: str, content_type: str, size: int, header: bytes = b"") -> None:
    if size <= 0:
        raise UploadRejected("The file is empty.")
    if size > settings.DOCUMENT_MAX_BYTES:
        raise UploadRejected("The file is larger than 25 MB.", status=413)
    if content_type not in ALLOWED_TYPES:
        raise UploadRejected("This file type is not accepted.")
    if not filename or len(filename) > 255:
        raise UploadRejected("The file name is not valid.")
    # Header injection (CR/LF) or control characters in a filename would reach
    # Content-Disposition; refuse at the door rather than escape at every use.
    if any(ord(char) < 32 or ord(char) == 127 for char in filename):
        raise UploadRejected("The file name is not valid.")
    if any(char in filename for char in ('"', "/", "\\")):
        raise UploadRejected("The file name is not valid.")
    if header:
        matched = [types for magic, types in _MAGIC.items() if header.startswith(magic)]
        if matched:
            if content_type not in set().union(*matched):
                raise UploadRejected("The file contents do not match its type.")
        elif content_type not in {"text/csv", "text/plain"}:
            # A binary type with no recognised magic number is either mislabelled
            # or an executable renamed to a document extension.
            raise UploadRejected("The file contents do not match its type.")


def scan_for_malware(*, filename: str, content: bytes) -> tuple[bool, str]:
    """A malware-scan hook. The default implementation is structural.

    A ClamAV or vendor scanner plugs in here without changing callers. Returning
    ``(False, reason)`` rejects the upload. This stub only catches the EICAR
    test string; it is not a real antivirus and ``Document.malware_scanned`` is
    only as strong as this hook.
    """
    if b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE" in content:
        return False, "malware-signature"
    return True, "clean"


class ObjectStore(ABC):
    @abstractmethod
    def put(self, key: str, data: bytes, *, content_type: str) -> None: ...

    @abstractmethod
    def get(self, key: str) -> bytes: ...

    @abstractmethod
    def delete(self, key: str) -> None: ...


class InMemoryObjectStore(ObjectStore):
    """Test backend. Process-local; nothing is written to disk or the network."""

    def __init__(self):
        self._objects: dict[str, tuple[bytes, str]] = {}

    def put(self, key: str, data: bytes, *, content_type: str) -> None:
        self._objects[key] = (data, content_type)

    def get(self, key: str) -> bytes:
        if key not in self._objects:
            raise KeyError(key)
        return self._objects[key][0]

    def delete(self, key: str) -> None:
        self._objects.pop(key, None)

    def clear(self) -> None:
        self._objects.clear()


class LocalPrivateObjectStore(ObjectStore):
    """Development backend: a private directory outside static/media."""

    def _path(self, key: str):
        root = settings.PRIVATE_MEDIA_ROOT
        if root is None:
            raise RuntimeError("PRIVATE_MEDIA_ROOT is not configured.")
        root_real = os.path.realpath(root)
        safe = key.replace("..", "_").lstrip("/")
        candidate = os.path.realpath(os.path.join(root_real, safe))  # noqa: PTH118
        if os.path.commonpath([root_real, candidate]) != root_real:
            raise ValueError("Storage key escapes the private media root.")
        return candidate

    def put(self, key: str, data: bytes, *, content_type: str) -> None:
        path = self._path(key)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as handle:
            handle.write(data)

    def get(self, key: str) -> bytes:
        with open(self._path(key), "rb") as handle:
            return handle.read()

    def delete(self, key: str) -> None:
        try:
            os.remove(self._path(key))
        except FileNotFoundError:
            pass


class S3ObjectStore(ObjectStore):
    """Cloudflare R2 through the S3 API. The bucket is never public."""

    def __init__(self):
        import boto3

        self.bucket = settings.R2_BUCKET
        self.client = boto3.client(
            "s3",
            endpoint_url=settings.R2_ENDPOINT_URL,
            aws_access_key_id=settings.R2_ACCESS_KEY_ID,
            aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
            region_name=settings.R2_REGION,
        )

    def put(self, key: str, data: bytes, *, content_type: str) -> None:
        self.client.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=data,
            ContentType=content_type,
            ServerSideEncryption="AES256",
            CacheControl="private, no-store",
        )

    def get(self, key: str) -> bytes:
        response = self.client.get_object(Bucket=self.bucket, Key=key)
        return response["Body"].read()

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def presigned_get(self, key: str, *, expires_in: int | None = None) -> str:
        """A short-lived URL for the server's own fetch. Not shown to a browser."""
        return self.client.generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": key},
            ExpiresIn=expires_in or min(settings.DOCUMENT_SIGNED_URL_TTL, 300),
        )


def store_class() -> type[ObjectStore]:
    path = getattr(settings, "DOCUMENT_STORAGE_BACKEND", "")
    if path:
        module, _, name = path.rpartition(".")
        import importlib

        return getattr(importlib.import_module(module), name)
    if not settings.R2_BUCKET:
        # Production refuses to boot without R2; elsewhere a private local dir
        # avoids requiring a bucket to run the portal in development.
        if settings.DEBUG:
            return LocalPrivateObjectStore
        raise UploadRejected("Private document storage is not configured.", status=503)
    return S3ObjectStore


_store: ObjectStore | None = None


def get_store() -> ObjectStore:
    global _store
    if _store is None:
        _store = store_class()()
    return _store


def reset_store() -> None:
    """Tests call this to drop a cached backend between cases."""
    global _store
    _store = None


# --- envelope encryption -------------------------------------------------------


def encrypt_for_storage(plaintext: bytes) -> tuple[bytes, bytes]:
    """Return (ciphertext_envelope, data_key). The data key is wrapped in the DB."""
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    data_key = secrets.token_bytes(32)
    nonce = secrets.token_bytes(12)
    sealed = AESGCM(data_key).encrypt(nonce, plaintext, None)
    return nonce + sealed, data_key


def decrypt_from_storage(envelope: bytes, data_key: bytes) -> bytes:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

    nonce, sealed = envelope[:12], envelope[12:]
    return AESGCM(data_key).decrypt(nonce, sealed, None)


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# --- signed download URLs ------------------------------------------------------


def build_download_token(document_id, *, user_id) -> str:
    signer = TimestampSigner(salt="document-download")
    return signer.sign(f"{document_id}:{user_id}")


def read_download_token(token: str) -> tuple[str, str] | None:
    signer = TimestampSigner(salt="document-download")
    try:
        value = signer.unsign(token, max_age=settings.DOCUMENT_SIGNED_URL_TTL)
    except (BadSignature, SignatureExpired):
        return None
    document_id, _, user_id = value.partition(":")
    if not document_id or not user_id:
        return None
    return document_id, user_id


def _unused():  # keep the encryption import intentional and lint-clean
    return encryption.encrypt_text
