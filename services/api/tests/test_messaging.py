"""2d: tenant-scoped messaging, redacted notifications and read receipts."""

import pytest
from django.core import mail

from audit.models import AuditAction, AuditLog
from messaging.models import Message, ReadReceipt, Thread


@pytest.mark.django_db
def test_threads_are_tenant_scoped(api_client, client_user, client_a, client_b, membership_a, membership_b):
    other = Thread.objects.create(client=client_b, subject="Other client")
    other.participants.add(client_user)
    mine = Thread.objects.create(client=client_a, subject="Mine")
    mine.participants.add(client_user)
    api_client.force_login(client_user)
    response = api_client.get("/api/threads/")
    ids = {item["id"] for item in response.json()["threads"]}
    assert ids == {str(mine.pk)}
    assert api_client.get(f"/api/threads/{other.pk}/").status_code == 404


@pytest.mark.django_db
def test_cannot_read_another_clients_thread(api_client, client_user, client_b, membership_a, membership_b):
    thread = Thread.objects.create(client=client_b, subject="Confidential")
    api_client.force_login(client_user)
    assert api_client.get(f"/api/threads/{thread.pk}/").status_code == 404


@pytest.mark.django_db
def test_message_notification_is_redacted(api_client, client_user, staff, staff_assigned, client_a, membership_a):
    thread = Thread.objects.create(client=client_a, subject="Q3 accounts")
    thread.participants.add(client_user, staff)
    api_client.force_login(client_user)
    response = api_client.post(
        f"/api/threads/{thread.pk}/messages/",
        {"body": "My TIN is 123456 and revenue was GHS 500,000. Please review."},
        content_type="application/json",
    )
    assert response.status_code == 201
    assert len(mail.outbox) == 1
    body = mail.outbox[0].body
    assert "123456" not in body
    assert "500,000" not in body
    assert "revenue" not in body
    assert "/portal/messages" in body
    assert AuditLog.objects.filter(action=AuditAction.MESSAGE_SENT).exists()


@pytest.mark.django_db
def test_reading_a_thread_creates_receipts(api_client, client_user, staff, staff_assigned, client_a, membership_a):
    thread = Thread.objects.create(client=client_a, subject="Hello")
    thread.participants.add(client_user, staff)
    Message.objects.create(thread=thread, sender=staff, body="Hi")
    api_client.force_login(client_user)
    api_client.get(f"/api/threads/{thread.pk}/")
    assert ReadReceipt.objects.filter(user=client_user).count() == 1


# --- unread counts -----------------------------------------------------------------


@pytest.mark.django_db
def test_thread_unread_counts_what_the_caller_has_not_read(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    """The count means "waiting for you", not "you have already read it"."""
    thread = Thread.objects.create(client=client_a, subject="Quarterly")
    thread.participants.add(client_user, staff)
    Message.objects.create(thread=thread, sender=staff, body="One")
    Message.objects.create(thread=thread, sender=staff, body="Two")
    Message.objects.create(thread=thread, sender=client_user, body="Mine")

    api_client.force_login(client_user)
    rows = api_client.get("/api/threads/").json()["threads"]
    assert rows[0]["unread"] == 2  # not the caller's own message

    # Opening the thread marks the two from the practice read.
    api_client.get(f"/api/threads/{thread.pk}/")
    rows = api_client.get("/api/threads/").json()["threads"]
    assert rows[0]["unread"] == 0


@pytest.mark.django_db
def test_the_client_dashboard_unread_count_is_not_inverted(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    """This used to count the messages the caller *had* read, so a full inbox
    reported zero."""
    thread = Thread.objects.create(client=client_a, subject="Hello")
    thread.participants.add(client_user, staff)
    for index in range(3):
        Message.objects.create(thread=thread, sender=staff, body=f"Message {index}")

    api_client.force_login(client_user)
    assert api_client.get("/api/client-dashboard/").json()["unread_messages"] == 3
    api_client.get(f"/api/threads/{thread.pk}/")
    assert api_client.get("/api/client-dashboard/").json()["unread_messages"] == 0


@pytest.mark.django_db
def test_a_new_thread_enrols_the_practice_side(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    """A reply must reach someone. Previously only the creator was a
    participant, so the practice never received the notification."""
    api_client.force_login(client_user)
    response = api_client.post(
        "/api/threads/",
        {"client": str(client_a.pk), "subject": "Question about VAT"},
        content_type="application/json",
    )
    assert response.status_code == 201
    thread = Thread.objects.get(pk=response.json()["thread"]["id"])
    participants = set(thread.participants.values_list("email", flat=True))
    assert client_user.email in participants
    assert staff.email in participants


@pytest.mark.django_db
def test_thread_list_carries_a_preview(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    thread = Thread.objects.create(client=client_a, subject="Preview")
    thread.participants.add(client_user, staff)
    Message.objects.create(thread=thread, sender=staff, body="The latest line")
    api_client.force_login(client_user)
    rows = api_client.get("/api/threads/").json()["threads"]
    assert rows[0]["last_message"]["body"] == "The latest line"
    assert rows[0]["last_message"]["sender_email"] == staff.email


@pytest.mark.django_db
def test_thread_list_query_count_does_not_grow_with_threads(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    """The sidebar badge calls this endpoint on every portal render, so the
    list must keep a fixed query budget no matter how many threads exist."""
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    def make_thread(index: int) -> Thread:
        thread = Thread.objects.create(client=client_a, subject=f"Thread {index}")
        thread.participants.add(client_user, staff)
        Message.objects.create(thread=thread, sender=staff, body=f"Hello {index}")
        return thread

    make_thread(0)
    api_client.force_login(client_user)
    with CaptureQueriesContext(connection) as one:
        first = api_client.get("/api/threads/")
    assert first.status_code == 200
    assert len(first.json()["threads"]) == 1

    for index in range(1, 7):
        make_thread(index)
    with CaptureQueriesContext(connection) as many:
        response = api_client.get("/api/threads/")
    assert response.status_code == 200
    rows = response.json()["threads"]
    assert len(rows) == 7
    assert all(row["unread"] == 1 for row in rows)
    assert len(many) == len(one), (
        f"query count grew from {len(one)} to {len(many)} as threads increased"
    )
