"""Document services: upload with envelope encryption, download token, ICS.

Kept separate from views so the storage and crypto path is testable without a
real R2 account.
"""

from __future__ import annotations

import os
import uuid

from django.conf import settings
from django.utils import timezone

from audit.models import AuditAction
from audit.services import record
from clients.models import Client
from clients.tenancy import can_upload

from .models import Document
from .storage import (
    UploadRejected,
    decrypt_from_storage,
    encrypt_for_storage,
    get_store,
    scan_for_malware,
    sha256_hex,
    validate_upload,
)


def storage_key_for(client: Client, filename: str) -> str:
    """Private, unguessable key. Never the user-supplied name."""
    safe = os.path.basename(filename).replace("\\", "_")[:120]
    return f"clients/{client.pk}/{uuid.uuid4().hex}/{safe}.enc"


def upload_document(
    *,
    user,
    client: Client,
    upload,
    filename: str,
    content_type: str,
    category: str = "general",
    folder: str = "",
    visibility: str = "client",
    company=None,
    request=None,
) -> Document:
    if not can_upload(user, client):
        raise UploadRejected("You are not allowed to upload for this client.", status=403)
    size = getattr(upload, "size", None) or 0
    header = upload.read(16)
    upload.seek(0)
    validate_upload(filename=filename, content_type=content_type, size=size, header=header)
    content = upload.read()
    size = len(content)
    validate_upload(filename=filename, content_type=content_type, size=size, header=content[:16])

    clean, scan_result = scan_for_malware(filename=filename, content=content)
    if not clean:
        raise UploadRejected("The file did not pass the malware scan.", status=422)

    envelope, data_key = encrypt_for_storage(content)
    key = storage_key_for(client, filename)
    store = get_store()
    store.put(key, envelope, content_type="application/octet-stream")

    document = Document(
        client=client,
        company=company,
        folder=folder[:120],
        category=category,
        filename=os.path.basename(filename)[:255],
        storage_key=key,
        content_type=content_type,
        size=size,
        sha256=sha256_hex(content),
        uploaded_by=user if getattr(user, "pk", None) else None,
        visibility=visibility,
        malware_scanned=True,
        scan_result=scan_result,
    )
    document.data_key = data_key
    try:
        document.save()
    except Exception:
        # Storage is not transactional. If the row cannot be written, remove
        # the orphaned encrypted object rather than leaving it behind.
        store.delete(key)
        raise

    record(
        action=AuditAction.DOCUMENT_UPLOADED,
        request=request,
        actor=user,
        client=client,
        object_type="document",
        object_id=document.pk,
        metadata={
            "category": category,
            "visibility": visibility,
            "size": size,
            "content_type": content_type,
        },
    )
    return document


def read_document_bytes(document: Document) -> bytes:
    envelope = get_store().get(document.storage_key)
    return decrypt_from_storage(envelope, document.data_key)


def record_view(document: Document, *, user, request=None, download: bool) -> None:
    record(
        action=AuditAction.DOCUMENT_DOWNLOADED if download else AuditAction.DOCUMENT_VIEWED,
        request=request,
        actor=user,
        client=document.client,
        object_type="document",
        object_id=document.pk,
        metadata={"category": document.category},
    )


def new_version(*, user, document: Document, upload, content_type: str, request=None) -> Document:
    """Replace the file contents, keeping the prior object as a version."""
    if not can_upload(user, document.client):
        raise UploadRejected("You are not allowed to upload for this client.", status=403)
    content = upload.read()
    validate_upload(
        filename=document.filename,
        content_type=content_type,
        size=len(content),
        header=content[:16],
    )
    clean, scan_result = scan_for_malware(filename=document.filename, content=content)
    if not clean:
        raise UploadRejected("The file did not pass the malware scan.", status=422)
    envelope, data_key = encrypt_for_storage(content)
    key = storage_key_for(document.client, document.filename)
    store = get_store()
    store.put(key, envelope, content_type="application/octet-stream")

    version = Document(
        client=document.client,
        company=document.company,
        folder=document.folder,
        category=document.category,
        filename=document.filename,
        storage_key=key,
        content_type=content_type,
        size=len(content),
        sha256=sha256_hex(content),
        uploaded_by=user if getattr(user, "pk", None) else None,
        visibility=document.visibility,
        version=document.version + 1,
        previous=document,
        malware_scanned=True,
        scan_result=scan_result,
    )
    version.data_key = data_key
    try:
        version.save()
    except Exception:
        store.delete(key)
        raise
    record(
        action=AuditAction.DOCUMENT_VERSION_ADDED,
        request=request,
        actor=user,
        client=document.client,
        object_type="document",
        object_id=version.pk,
        metadata={"version": version.version},
    )
    return version


def download_url(document: Document, *, user) -> str:
    """A same-origin API path plus a signed, expiring token."""
    from .storage import build_download_token

    token = build_download_token(document.pk, user_id=user.pk)
    return f"/api/documents/{document.pk}/download/?token={token}"


__all__ = [
    "upload_document",
    "read_document_bytes",
    "record_view",
    "new_version",
    "download_url",
    "UploadRejected",
    "timezone",
    "settings",
]
