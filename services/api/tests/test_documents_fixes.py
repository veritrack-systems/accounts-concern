"""Regression tests for document upload validation, download binding and versions."""

from unittest.mock import patch

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile

from documents.models import Document
from documents.services import new_version, upload_document
from documents.storage import (
    LocalPrivateObjectStore,
    UploadRejected,
    build_download_token,
    get_store,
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


def pdf(name="statement.pdf", body=b"%PDF-1.7\n" + b"x" * 64) -> SimpleUploadedFile:
    return SimpleUploadedFile(name, body, content_type="application/pdf")


@pytest.mark.django_db
def test_download_token_is_bound_to_the_user(
    api_client, client_user, other_client_user, staff, staff_assigned, client_a, membership_a
):
    api_client.force_login(client_user)
    created = api_client.post(
        "/api/documents/", {"client": str(client_a.pk), "file": pdf()}, format="multipart"
    )
    assert created.status_code == 201
    document_id = created.json()["document"]["id"]
    # A valid token for this document issued to another signed-in user.
    foreign_token = build_download_token(document_id, user_id=other_client_user.pk)
    response = api_client.get(f"/api/documents/{document_id}/download/?token={foreign_token}")
    assert response.status_code == 403
    # The token issued for the caller still works.
    own_token = build_download_token(document_id, user_id=client_user.pk)
    assert api_client.get(
        f"/api/documents/{document_id}/download/?token={own_token}"
    ).status_code == 200


def test_executable_renamed_as_pdf_is_rejected():
    with pytest.raises(UploadRejected) as exc:
        validate_upload(
            filename="invoice.pdf",
            content_type="application/pdf",
            size=100,
            header=b"MZ\x90\x00",
        )
    assert "do not match" in exc.value.message


def test_text_csv_without_magic_is_allowed():
    validate_upload(
        filename="ledger.csv",
        content_type="text/csv",
        size=100,
        header=b"date,amount\n",
    )
    validate_upload(
        filename="notes.txt",
        content_type="text/plain",
        size=100,
        header=b"hello world\n",
    )


def test_text_csv_claimed_as_pdf_is_rejected():
    with pytest.raises(UploadRejected):
        validate_upload(
            filename="ledger.pdf",
            content_type="application/pdf",
            size=100,
            header=b"date,amount\n",
        )


@pytest.mark.parametrize(
    "name",
    ["evil\r\nX-Injected: 1.pdf", "evil\x00.pdf", "bad/../../path.pdf", 'quote".pdf'],
)
def test_filenames_with_control_or_path_characters_are_rejected(name):
    with pytest.raises(UploadRejected) as exc:
        validate_upload(filename=name, content_type="application/pdf", size=100, header=b"%PDF")
    assert exc.value.message == "The file name is not valid."


@pytest.mark.django_db
def test_upload_rejects_executable_disguised_as_pdf_through_the_api(
    api_client, client_user, client_a, membership_a
):
    api_client.force_login(client_user)
    disguised = SimpleUploadedFile(
        "invoice.pdf", b"MZ\x90\x00\x03\x00\x00\x00", content_type="application/pdf"
    )
    response = api_client.post(
        "/api/documents/", {"client": str(client_a.pk), "file": disguised}, format="multipart"
    )
    assert response.status_code == 400
    assert Document.objects.count() == 0


@pytest.mark.django_db
def test_client_upload_visibility_is_forced_to_client(
    api_client, client_user, client_a, membership_a
):
    api_client.force_login(client_user)
    response = api_client.post(
        "/api/documents/",
        {"client": str(client_a.pk), "file": pdf(), "visibility": "staff"},
        format="multipart",
    )
    assert response.status_code == 201
    assert Document.objects.get().visibility == Document.Visibility.CLIENT


@pytest.mark.django_db
def test_client_cannot_fulfil_a_request_with_a_staff_only_document(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    from clients.models import ClientRequest
    from documents.models import DocumentRequestItem

    request_row = ClientRequest.objects.create(client=client_a, title="Pack")
    item = DocumentRequestItem.objects.create(request=request_row, label="Statements")
    staff_doc = upload_document(
        user=staff,
        client=client_a,
        upload=pdf("internal.pdf"),
        filename="internal.pdf",
        content_type="application/pdf",
        visibility="staff",
    )
    api_client.force_login(client_user)
    response = api_client.post(
        f"/api/document-requests/items/{item.pk}/fulfil/",
        {"document": str(staff_doc.pk)},
        content_type="application/json",
    )
    assert response.status_code == 404
    item.refresh_from_db()
    assert item.is_fulfilled is False


@pytest.mark.django_db
def test_upload_cleans_up_stored_object_when_the_row_save_fails(
    client_user, client_a, membership_a
):
    upload = pdf()
    with patch.object(Document, "save", side_effect=RuntimeError("db down")):
        with pytest.raises(RuntimeError):
            upload_document(
                user=client_user,
                client=client_a,
                upload=upload,
                filename="a.pdf",
                content_type="application/pdf",
            )
    # The object was put before the failing save and must have been removed.
    store = get_store()
    assert store._objects == {}


@pytest.mark.django_db
def test_delete_removes_the_whole_version_chain(api_client, staff, staff_assigned, client_a):
    api_client.force_login(staff)
    created = api_client.post(
        "/api/documents/", {"client": str(client_a.pk), "file": pdf("v1.pdf")}, format="multipart"
    )
    document_id = created.json()["document"]["id"]
    second = api_client.post(
        f"/api/documents/{document_id}/versions/",
        {"file": pdf("v2.pdf", b"%PDF-1.7\nnew")},
        format="multipart",
    )
    assert second.status_code == 201
    version_id = second.json()["document"]["id"]
    keys = set(Document.objects.values_list("storage_key", flat=True))
    assert len(keys) == 2

    deleted = api_client.delete(f"/api/documents/{version_id}/")
    assert deleted.status_code == 204
    assert Document.objects.count() == 0
    assert get_store()._objects == {}
    _ = new_version


def test_download_content_disposition_strips_header_injection(
    api_client, client_user, client_a, membership_a
):
    # A legacy row could hold a bad name; the response header must still be safe.
    from documents.models import Document as DocumentModel

    document = upload_document(
        user=client_user,
        client=client_a,
        upload=pdf("legacy.pdf"),
        filename="legacy.pdf",
        content_type="application/pdf",
    )
    DocumentModel.objects.filter(pk=document.pk).update(filename='legacy\r\nX-Evil: "yes".pdf')
    api_client.force_login(client_user)
    token = build_download_token(document.pk, user_id=client_user.pk)
    response = api_client.get(f"/api/documents/{document.pk}/download/?token={token}")
    assert response.status_code == 200
    header = response["Content-Disposition"]
    assert "\r" not in header and "\n" not in header
    assert "filename=" in header


def test_local_store_refuses_a_key_that_escapes_the_root(settings, tmp_path):
    settings.PRIVATE_MEDIA_ROOT = str(tmp_path)
    store = LocalPrivateObjectStore()
    assert store._path("clients/a/file.enc").startswith(str(tmp_path))
    # ".." is replaced and an absolute key is stripped; crafted traversal cannot
    # point outside the private root.
    assert store._path("/../../etc/passwd").startswith(str(tmp_path))
    import os

    assert os.path.commonpath([str(tmp_path), store._path("a/b/c")]) == str(tmp_path)


def test_in_memory_store_instances_are_isolated():
    from documents.storage import InMemoryObjectStore

    first = InMemoryObjectStore()
    second = InMemoryObjectStore()
    first.put("k", b"v", content_type="application/octet-stream")
    assert first.get("k") == b"v"
    with pytest.raises(KeyError):
        second.get("k")
