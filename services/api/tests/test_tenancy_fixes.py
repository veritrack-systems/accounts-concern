"""Regression tests for writable tenancy FKs, thread visibility and client requests."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from accounts.models import Role
from clients.models import ClientCompany, ClientMembership, ClientRequest
from tasks.models import Appointment, Task
from tests.conftest import make_user

ACCRA = ZoneInfo("Africa/Accra")


# --- company serializer -----------------------------------------------------------


@pytest.mark.django_db
def test_company_post_ignores_a_forged_client_in_the_body(api_client, staff, staff_assigned, client_a, client_b):
    api_client.force_login(staff)
    StaffAssignment = __import__("clients.models", fromlist=["StaffAssignment"]).StaffAssignment
    StaffAssignment.objects.create(user=staff, client=client_b)
    response = api_client.post(
        f"/api/clients/{client_a.pk}/companies/",
        {"client": str(client_b.pk), "legal_name": "Forged Ltd"},
        content_type="application/json",
    )
    assert response.status_code == 201
    company = ClientCompany.objects.get(pk=response.json()["company"]["id"])
    assert company.client_id == client_a.pk


@pytest.mark.django_db
def test_company_patch_cannot_move_a_company_to_another_client(api_client, staff, staff_assigned, client_a, client_b):
    from clients.models import StaffAssignment

    StaffAssignment.objects.create(user=staff, client=client_b)
    company = ClientCompany.objects.create(client=client_a, legal_name="Alpha Trading")
    api_client.force_login(staff)
    response = api_client.patch(
        f"/api/companies/{company.pk}/",
        {"client": str(client_b.pk), "industry": "Logistics"},
        content_type="application/json",
    )
    assert response.status_code == 200
    company.refresh_from_db()
    assert company.client_id == client_a.pk
    assert company.industry == "Logistics"


# --- membership serializer --------------------------------------------------------


@pytest.mark.django_db
def test_membership_patch_cannot_change_user_or_client(
    api_client, partner, client_a, client_b, client_user, membership_a
):
    other = make_user("other-contact@example.com")
    api_client.force_login(partner)
    response = api_client.patch(
        f"/api/memberships/{membership_a.pk}/",
        {"user": str(other.pk), "client": str(client_b.pk), "can_upload": False},
        content_type="application/json",
    )
    assert response.status_code == 200
    membership = ClientMembership.objects.get(pk=membership_a.pk)
    assert membership.user_id == client_user.pk
    assert membership.client_id == client_a.pk
    assert membership.can_upload is False


@pytest.mark.django_db
def test_membership_patch_rejects_user_change_to_a_platform_admin(
    api_client, partner, client_a, membership_a
):
    """A PATCH cannot promote an existing client's membership to a staff user."""
    api_client.force_login(partner)
    response = api_client.patch(
        f"/api/memberships/{membership_a.pk}/",
        {"user": str(partner.pk)},
        content_type="application/json",
    )
    assert response.status_code == 200
    membership = ClientMembership.objects.get(pk=membership_a.pk)
    assert membership.user_id != partner.pk


# --- task serializer --------------------------------------------------------------


@pytest.mark.django_db
def test_client_cannot_edit_any_task_field_except_status_done(
    api_client, client_user, client_a, membership_a
):
    task = Task.objects.create(
        client=client_a, title="Send bank statements", client_visible=True
    )
    api_client.force_login(client_user)
    for payload, expected in (
        ({"status": Task.Status.DONE}, 200),
        ({"status": Task.Status.BLOCKED}, 403),
        ({"title": "Tampered"}, 403),
        ({"client_visible": False}, 403),
        ({"assignee": str(client_user.pk), "status": Task.Status.DONE}, 403),
    ):
        response = api_client.patch(
            f"/api/tasks/{task.pk}/", payload, content_type="application/json"
        )
        assert response.status_code == expected, (payload, response.content)


@pytest.mark.django_db
def test_client_cannot_set_status_back_to_todo(api_client, client_user, client_a, membership_a):
    task = Task.objects.create(
        client=client_a, title="Done already", client_visible=True, status=Task.Status.DONE
    )
    api_client.force_login(client_user)
    response = api_client.patch(
        f"/api/tasks/{task.pk}/", {"status": Task.Status.TODO}, content_type="application/json"
    )
    assert response.status_code == 403


@pytest.mark.django_db
def test_staff_task_assignee_must_be_active_staff(api_client, staff, staff_assigned, client_a, client_user):
    task = Task.objects.create(client=client_a, title="Review", created_by=staff)
    api_client.force_login(staff)
    not_staff = api_client.patch(
        f"/api/tasks/{task.pk}/",
        {"assignee": str(client_user.pk)},
        content_type="application/json",
    )
    assert not_staff.status_code == 400
    task.refresh_from_db()
    assert task.assignee_id is None

    ok = api_client.patch(
        f"/api/tasks/{task.pk}/",
        {"assignee": str(staff.pk)},
        content_type="application/json",
    )
    assert ok.status_code == 200
    task.refresh_from_db()
    assert task.assignee_id == staff.pk


@pytest.mark.django_db
def test_staff_cannot_move_a_task_to_a_client_outside_scope(
    api_client, staff, staff_assigned, client_a, client_b
):
    task = Task.objects.create(client=client_b, title="Other", created_by=staff)
    api_client.force_login(staff)
    response = api_client.patch(
        f"/api/tasks/{task.pk}/", {"client": str(client_a.pk)}, content_type="application/json"
    )
    assert response.status_code == 404
    task.refresh_from_db()
    assert task.client_id == client_b.pk


@pytest.mark.django_db
def test_staff_task_create_cannot_attach_to_an_out_of_scope_client(
    api_client, staff, staff_assigned, client_b
):
    api_client.force_login(staff)
    response = api_client.post(
        "/api/tasks/",
        {"client": str(client_b.pk), "title": "Forged"},
        content_type="application/json",
    )
    assert response.status_code == 404
    assert not Task.objects.filter(title="Forged").exists()


# --- appointments -----------------------------------------------------------------


@pytest.mark.django_db
def test_client_cannot_book_with_a_non_staff_assignee(api_client, client_user, client_a, membership_a):
    api_client.force_login(client_user)
    start = datetime(2027, 3, 1, 9, 0, tzinfo=ACCRA)
    response = api_client.post(
        "/api/appointments/",
        {
            "client": str(client_a.pk),
            "staff": str(client_user.pk),
            "start": start.isoformat(),
            "end": (start + timedelta(hours=1)).isoformat(),
        },
        content_type="application/json",
    )
    assert response.status_code == 400
    assert not Appointment.objects.exists()


@pytest.mark.django_db
def test_client_cannot_patch_appointment_fields_other_than_cancel(
    api_client, client_user, client_a, membership_a, staff
):
    start = datetime(2027, 3, 2, 9, 0, tzinfo=ACCRA)
    appointment = Appointment.objects.create(
        client=client_a, staff=staff, start=start, end=start + timedelta(hours=1)
    )
    api_client.force_login(client_user)
    for payload in (
        {"start": "2027-03-02T10:00:00+00:00"},
        {"staff": str(client_user.pk)},
        {"status": Appointment.Status.CONFIRMED},
        {"status": Appointment.Status.CANCELLED, "notes": "x"},
    ):
        response = api_client.patch(
            f"/api/appointments/{appointment.pk}/", payload, content_type="application/json"
        )
        assert response.status_code == 403, payload

    cancelled = api_client.patch(
        f"/api/appointments/{appointment.pk}/",
        {"status": Appointment.Status.CANCELLED},
        content_type="application/json",
    )
    assert cancelled.status_code == 200


@pytest.mark.django_db
def test_staff_appointment_patch_rejects_out_of_scope_client_and_non_staff(
    api_client, staff, staff_assigned, client_a, client_b, client_user
):
    start = datetime(2027, 3, 3, 9, 0, tzinfo=ACCRA)
    appointment = Appointment.objects.create(
        client=client_a, staff=staff, start=start, end=start + timedelta(hours=1)
    )
    api_client.force_login(staff)
    out = api_client.patch(
        f"/api/appointments/{appointment.pk}/",
        {"client": str(client_b.pk)},
        content_type="application/json",
    )
    assert out.status_code == 404

    bad_staff = api_client.patch(
        f"/api/appointments/{appointment.pk}/",
        {"staff": str(client_user.pk)},
        content_type="application/json",
    )
    assert bad_staff.status_code == 400


# --- messaging: participant-only threads ------------------------------------------


@pytest.mark.django_db
def test_a_client_contact_entry_cannot_read_a_thread_they_are_not_on(
    api_client, client_user, other_client_user, client_a, membership_a
):
    """Two contacts at the same client are not automatically peers in every thread."""
    from messaging.models import Thread

    other_contact = make_user("second-contact@example.com", role=Role.CLIENT)
    ClientMembership.objects.create(user=other_contact, client=client_a)
    thread = Thread.objects.create(client=client_a, subject="Private to one contact")
    thread.participants.add(client_user)

    api_client.force_login(other_contact)
    assert api_client.get("/api/threads/").json()["threads"] == []
    assert api_client.get(f"/api/threads/{thread.pk}/").status_code == 404
    assert api_client.post(
        f"/api/threads/{thread.pk}/messages/",
        {"body": "Hello"},
        content_type="application/json",
    ).status_code == 404


@pytest.mark.django_db
def test_a_client_contact_listed_as_thread_participant_can_read_it(
    api_client, client_user, client_a, membership_a
):
    from messaging.models import Thread

    thread = Thread.objects.create(client=client_a, subject="Mine")
    thread.participants.add(client_user)
    api_client.force_login(client_user)
    assert api_client.get(f"/api/threads/{thread.pk}/").status_code == 200


@pytest.mark.django_db
def test_staff_assigned_to_the_client_can_see_the_thread_even_without_participation(
    api_client, staff, staff_assigned, client_a
):
    from messaging.models import Thread

    thread = Thread.objects.create(client=client_a, subject="Escalation")
    api_client.force_login(staff)
    assert api_client.get(f"/api/threads/{thread.pk}/").status_code == 200
    assert len(api_client.get("/api/threads/").json()["threads"]) == 1


@pytest.mark.django_db
def test_client_cannot_attach_a_staff_only_document_to_a_message(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    from django.core.files.uploadedfile import SimpleUploadedFile

    from documents.services import upload_document
    from messaging.models import Thread

    staff_doc = upload_document(
        user=staff,
        client=client_a,
        upload=SimpleUploadedFile("internal.pdf", b"%PDF-1.7\nx", content_type="application/pdf"),
        filename="internal.pdf",
        content_type="application/pdf",
        visibility="staff",
    )
    thread = Thread.objects.create(client=client_a, subject="Files")
    thread.participants.add(client_user, staff)
    api_client.force_login(client_user)
    response = api_client.post(
        f"/api/threads/{thread.pk}/messages/",
        {"body": "See attached", "attachments": [str(staff_doc.pk)]},
        content_type="application/json",
    )
    assert response.status_code == 404


@pytest.mark.django_db
def test_client_never_sees_the_filename_of_a_staff_only_attachment(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    from django.core.files.uploadedfile import SimpleUploadedFile

    from documents.models import Document
    from documents.services import upload_document
    from messaging.models import Message, MessageAttachment, Thread

    staff_doc = upload_document(
        user=staff,
        client=client_a,
        upload=SimpleUploadedFile("internal.pdf", b"%PDF-1.7\nx", content_type="application/pdf"),
        filename="internal.pdf",
        content_type="application/pdf",
        visibility="staff",
    )
    thread = Thread.objects.create(client=client_a, subject="Files")
    thread.participants.add(client_user, staff)
    message = Message.objects.create(thread=thread, sender=staff, body="Internal note")
    MessageAttachment.objects.create(message=message, document=staff_doc)

    api_client.force_login(client_user)
    payload = api_client.get(f"/api/threads/{thread.pk}/").json()
    assert payload["messages"][0]["attachments"] == []
    _ = Document


# --- client request status --------------------------------------------------------


@pytest.mark.django_db
def test_staff_can_cancel_a_client_request(api_client, staff, staff_assigned, client_a):
    from audit.models import AuditAction, AuditLog

    item = ClientRequest.objects.create(client=client_a, title="Year-end pack")
    api_client.force_login(staff)
    response = api_client.patch(
        f"/api/client-requests/{item.pk}/",
        {"status": ClientRequest.Status.CANCELLED},
        content_type="application/json",
    )
    assert response.status_code == 200
    assert response.json()["request"]["status"] == ClientRequest.Status.CANCELLED
    assert AuditLog.objects.filter(action=AuditAction.CLIENT_REQUEST_UPDATED).exists()
    item.refresh_from_db()
    assert item.status == ClientRequest.Status.CANCELLED


@pytest.mark.django_db
def test_only_staff_can_close_a_client_request(api_client, client_user, client_a, membership_a):
    item = ClientRequest.objects.create(client=client_a, title="Year-end pack")
    api_client.force_login(client_user)
    response = api_client.patch(
        f"/api/client-requests/{item.pk}/",
        {"status": ClientRequest.Status.FULFILLED},
        content_type="application/json",
    )
    assert response.status_code == 403
    item.refresh_from_db()
    assert item.status == ClientRequest.Status.OPEN


@pytest.mark.django_db
def test_client_request_status_cannot_be_reopened(api_client, staff, staff_assigned, client_a):
    item = ClientRequest.objects.create(
        client=client_a, title="Done", status=ClientRequest.Status.FULFILLED
    )
    api_client.force_login(staff)
    response = api_client.patch(
        f"/api/client-requests/{item.pk}/",
        {"status": ClientRequest.Status.OPEN},
        content_type="application/json",
    )
    assert response.status_code == 400
    item.refresh_from_db()
    assert item.status == ClientRequest.Status.FULFILLED


@pytest.mark.django_db
def test_staff_cannot_change_another_tenants_client_request(
    api_client, staff, client_b
):
    from clients.models import StaffAssignment

    _ = StaffAssignment
    item = ClientRequest.objects.create(client=client_b, title="Theirs")
    api_client.force_login(staff)
    response = api_client.patch(
        f"/api/client-requests/{item.pk}/",
        {"status": ClientRequest.Status.CANCELLED},
        content_type="application/json",
    )
    assert response.status_code == 404


# --- client dashboard document count ----------------------------------------------


@pytest.mark.django_db
def test_client_dashboard_does_not_count_staff_only_documents(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    from django.core.files.uploadedfile import SimpleUploadedFile

    from documents.services import upload_document

    upload_document(
        user=staff,
        client=client_a,
        upload=SimpleUploadedFile("internal.pdf", b"%PDF-1.7\nx", content_type="application/pdf"),
        filename="internal.pdf",
        content_type="application/pdf",
        visibility="staff",
    )
    upload_document(
        user=staff,
        client=client_a,
        upload=SimpleUploadedFile("shared.pdf", b"%PDF-1.7\nx", content_type="application/pdf"),
        filename="shared.pdf",
        content_type="application/pdf",
        visibility="client",
    )
    api_client.force_login(client_user)
    body = api_client.get("/api/client-dashboard/").json()
    assert body["counts"]["documents"] == 1
    assert len(body["documents"]) == 1
    assert body["documents"][0]["filename"] == "shared.pdf"


# --- audit viewer pagination ------------------------------------------------------


@pytest.mark.django_db
def test_audit_list_supports_limit_and_offset(api_client, partner):
    from audit.models import AuditAction, AuditLog
    from audit.services import record

    for _ in range(5):
        record(action=AuditAction.LOGIN_SUCCEEDED)
    api_client.force_login(partner)
    page = api_client.get("/api/audit/?limit=2&offset=1").json()
    assert page["total"] == 5
    assert page["limit"] == 2
    assert page["offset"] == 1
    assert len(page["events"]) == 2
    assert AuditLog.objects.count() == 5

    capped = api_client.get("/api/audit/?limit=100000").json()
    assert capped["limit"] == 500


@pytest.mark.django_db
def test_audit_list_rejects_negative_offset(api_client, partner):
    from audit.models import AuditAction
    from audit.services import record

    record(action=AuditAction.LOGIN_SUCCEEDED)
    api_client.force_login(partner)
    payload = api_client.get("/api/audit/?offset=-5").json()
    assert payload["offset"] == 0
    assert len(payload["events"]) == 1


# --- connectors -------------------------------------------------------------------


def test_connectors_require_https():
    from integrations.base import ConnectorError, assert_allowed_host

    with pytest.raises(ConnectorError):
        assert_allowed_host("http://quickbooks.api.intuit.com/v3/company", "qbo")


@pytest.mark.django_db
def test_plain_staff_cannot_grant_adjust_or_revoke_a_membership(
    api_client, staff, staff_assigned, client_a, membership_a, client_user
):
    """Client access is an assignment action: managers and partners only.

    The team screen gates the control on `manage_assignments`, and the API
    must enforce the same rule rather than trusting the hidden button.
    """
    api_client.force_login(staff)
    granted = api_client.post(
        "/api/memberships/",
        {"user": str(client_user.pk), "client": str(client_a.pk)},
        content_type="application/json",
    )
    assert granted.status_code == 404
    adjusted = api_client.patch(
        f"/api/memberships/{membership_a.pk}/",
        {"can_upload": False},
        content_type="application/json",
    )
    assert adjusted.status_code == 403
    revoked = api_client.delete(f"/api/memberships/{membership_a.pk}/")
    assert revoked.status_code == 403
    assert ClientMembership.objects.filter(pk=membership_a.pk).exists()
