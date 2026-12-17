"""2c: private/encrypted documents, limits, types, signed URLs, audit."""

from unittest.mock import patch

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.utils import timezone

from audit.models import AuditAction, AuditLog
from documents.models import Document
from documents.services import read_document_bytes
from documents.storage import (
    UploadRejected,
    build_download_token,
    get_store,
    read_download_token,
    reset_store,
    validate_upload,
)


@pytest.fixture(autouse=True)
def in_memory_store(settings):
    settings.DOCUMENT_STORAGE_BACKEND = "documents.storage.InMemoryObjectStore"
    reset_store()
    get_store().clear()
    yield
    get_store().clear()
    reset_store()


def pdf(name="statement.pdf", size=None) -> SimpleUploadedFile:
    body = b"%PDF-1.7\n" + b"x" * 64
    if size:
        body = b"%PDF-1.7\n" + b"x" * (size - 9)
    return SimpleUploadedFile(name, body, content_type="application/pdf")


@pytest.mark.django_db
def test_upload_is_encrypted_at_rest_and_downloadable(api_client, client_user, client_a, membership_a):
    api_client.force_login(client_user)
    response = api_client.post(
        "/api/documents/",
        {"client": str(client_a.pk), "file": pdf(), "category": "financial-statements"},
        format="multipart",
    )
    assert response.status_code == 201, response.content
    document = Document.objects.get()
    stored = get_store().get(document.storage_key)
    # Ciphertext, not the original PDF bytes.
    assert not stored.startswith(b"%PDF")
    assert read_document_bytes(document).startswith(b"%PDF")

    detail = api_client.get(f"/api/documents/{document.pk}/")
    assert detail.status_code == 200
    url = detail.json()["document"]["download_url"]
    download = api_client.get(url)
    assert download.status_code == 200
    assert download.content.startswith(b"%PDF")
    assert download["Cache-Control"] == "private, no-store"
    assert AuditLog.objects.filter(action=AuditAction.DOCUMENT_UPLOADED).exists()
    assert AuditLog.objects.filter(action=AuditAction.DOCUMENT_VIEWED).exists()
    assert AuditLog.objects.filter(action=AuditAction.DOCUMENT_DOWNLOADED).exists()


@pytest.mark.django_db
def test_document_of_another_tenant_is_404(api_client, client_user, client_a, client_b, membership_a, membership_b):
    api_client.force_login(client_user)
    api_client.post(
        "/api/documents/",
        {"client": str(client_a.pk), "file": pdf()},
        format="multipart",
    )
    document = Document.objects.get()
    other = __import__("django.test", fromlist=["Client"]).Client()
    from tests.conftest import make_user

    outsider = make_user("outsider@example.com")
    other.force_login(outsider)
    assert other.get(f"/api/documents/{document.pk}/").status_code == 404


@pytest.mark.django_db
def test_cannot_upload_for_another_client(api_client, client_user, client_b, membership_a):
    api_client.force_login(client_user)
    response = api_client.post(
        "/api/documents/", {"client": str(client_b.pk), "file": pdf()}, format="multipart"
    )
    assert response.status_code == 404


@pytest.mark.django_db
def test_oversize_and_disallowed_type_are_rejected(api_client, client_user, client_a, membership_a):
    api_client.force_login(client_user)
    too_big = pdf(size=26 * 1024 * 1024)
    big = api_client.post(
        "/api/documents/", {"client": str(client_a.pk), "file": too_big}, format="multipart"
    )
    assert big.status_code == 413

    exe = SimpleUploadedFile("run.exe", b"MZ\x90\x00", content_type="application/x-msdownload")
    bad_type = api_client.post(
        "/api/documents/", {"client": str(client_a.pk), "file": exe}, format="multipart"
    )
    assert bad_type.status_code == 400
    assert Document.objects.count() == 0


@pytest.mark.django_db
def test_malware_scan_hook_rejects(api_client, client_user, client_a, membership_a):
    api_client.force_login(client_user)
    eicar = SimpleUploadedFile(
        "eicar.pdf", b"%PDF-1.7 EICAR-STANDARD-ANTIVIRUS-TEST-FILE", content_type="application/pdf"
    )
    response = api_client.post(
        "/api/documents/", {"client": str(client_a.pk), "file": eicar}, format="multipart"
    )
    assert response.status_code == 422


def test_validate_upload_checks_size_type_and_magic():
    with pytest.raises(UploadRejected):
        validate_upload(filename="a.exe", content_type="application/x-msdownload", size=10)
    with pytest.raises(UploadRejected):
        validate_upload(filename="a.pdf", content_type="application/pdf", size=0)
    # A PNG header labelled as PDF is refused.
    with pytest.raises(UploadRejected):
        validate_upload(
            filename="a.pdf",
            content_type="application/pdf",
            size=100,
            header=b"\x89PNG\r\n\x1a\n",
        )


def test_signed_download_token_expires(settings):
    settings.DOCUMENT_SIGNED_URL_TTL = 300
    token = build_download_token("doc-1", user_id="user-1")
    assert read_download_token(token) is not None
    with patch("django.core.signing.time.time", return_value=timezone.now().timestamp() + 3600):
        assert read_download_token(token) is None


@pytest.mark.django_db
def test_expired_download_link_is_refused(api_client, client_user, client_a, membership_a, settings):
    api_client.force_login(client_user)
    api_client.post(
        "/api/documents/", {"client": str(client_a.pk), "file": pdf()}, format="multipart"
    )
    document = Document.objects.get()
    settings.DOCUMENT_SIGNED_URL_TTL = -1  # immediately stale
    token = build_download_token(document.pk, user_id=client_user.pk)
    response = api_client.get(f"/api/documents/{document.pk}/download/?token={token}")
    assert response.status_code == 403


@pytest.mark.django_db
def test_staff_only_visibility_hidden_from_client(api_client, client_user, staff, staff_assigned, client_a, membership_a):
    from documents.services import upload_document

    staff_doc = upload_document(
        user=staff,
        client=client_a,
        upload=pdf("internal.pdf"),
        filename="internal.pdf",
        content_type="application/pdf",
        visibility="staff",
    )
    api_client.force_login(client_user)
    assert api_client.get(f"/api/documents/{staff_doc.pk}/").status_code == 404
    listing = api_client.get("/api/documents/").json()["documents"]
    assert all(item["id"] != str(staff_doc.pk) for item in listing)


@pytest.mark.django_db
def test_versioning_keeps_the_previous_object(api_client, staff, staff_assigned, client_a):
    api_client.force_login(staff)
    first = api_client.post(
        "/api/documents/", {"client": str(client_a.pk), "file": pdf("v1.pdf")}, format="multipart"
    )
    document_id = first.json()["document"]["id"]
    second = api_client.post(
        f"/api/documents/{document_id}/versions/",
        {"file": SimpleUploadedFile("v2.pdf", b"%PDF-1.7\nnew-bytes", content_type="application/pdf")},
        format="multipart",
    )
    assert second.status_code == 201
    assert second.json()["document"]["version"] == 2
    assert AuditLog.objects.filter(action=AuditAction.DOCUMENT_VERSION_ADDED).exists()
    assert Document.objects.count() == 2


# --- requested-documents checklist ------------------------------------------------


@pytest.mark.django_db
def test_a_client_can_tick_off_a_requested_item(api_client, client_user, client_a, membership_a):
    """``DocumentRequestItem.fulfil`` and its audit action existed with no
    caller, so a request list could never be completed."""
    from clients.models import ClientRequest
    from documents.models import DocumentRequestItem

    request_row = ClientRequest.objects.create(client=client_a, title="Year-end pack")
    item = DocumentRequestItem.objects.create(request=request_row, label="Bank statements")

    api_client.force_login(client_user)
    uploaded = api_client.post(
        "/api/documents/",
        {"client": str(client_a.pk), "file": pdf("statement.pdf"), "category": "tax"},
        format="multipart",
    )
    assert uploaded.status_code == 201, uploaded.content
    document_id = uploaded.json()["document"]["id"]

    response = api_client.post(
        f"/api/document-requests/items/{item.pk}/fulfil/",
        {"document": document_id},
        content_type="application/json",
    )
    assert response.status_code == 200
    item.refresh_from_db()
    assert item.is_fulfilled
    assert str(item.document_id) == document_id
    assert AuditLog.objects.filter(action=AuditAction.DOCUMENT_REQUEST_FULFILLED).exists()


@pytest.mark.django_db
def test_a_client_cannot_fulfil_an_item_with_another_clients_document(
    api_client, client_user, other_client_user, client_a, client_b, membership_a, membership_b
):
    from clients.models import ClientRequest
    from documents.models import DocumentRequestItem

    request_row = ClientRequest.objects.create(client=client_a, title="Mine")
    item = DocumentRequestItem.objects.create(request=request_row, label="Statements")
    from django.test import Client as DjangoClient

    theirs = DjangoClient()
    theirs.force_login(other_client_user)
    uploaded = theirs.post(
        "/api/documents/",
        {"client": str(client_b.pk), "file": pdf("other.pdf"), "category": "tax"},
        format="multipart",
    )
    assert uploaded.status_code == 201, uploaded.content
    foreign_id = uploaded.json()["document"]["id"]

    api_client.force_login(client_user)
    response = api_client.post(
        f"/api/document-requests/items/{item.pk}/fulfil/",
        {"document": foreign_id},
        content_type="application/json",
    )
    assert response.status_code == 404
    item.refresh_from_db()
    assert item.is_fulfilled is False
