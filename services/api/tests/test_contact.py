from datetime import timedelta
from unittest.mock import patch

import pytest
from django.core import mail
from django.test import Client
from django.utils import timezone

from contact.firm import consultation_recipients, enquiry_recipients, load_firm
from contact.models import Enquiry, RateHit
from contact.security import hash_ip
from contact.services import accra_today


def contact_payload(**overrides):
    data = {
        "name": "Test Sender",
        "email": "sender@example.com",
        "phone": "+233240000000",
        "message": "We need help closing the books for a small trading company.",
        "consent": True,
        "companyWebsite": "",
        "turnstileToken": "token-from-widget",
    }
    data.update(overrides)
    return data


def booking_payload(**overrides):
    data = contact_payload(
        preferredDate=(accra_today() + timedelta(days=3)).isoformat(),
        mode="video",
        topic="tax",
        notes="Prefer a morning slot.",
    )
    data.pop("message")
    data.update(overrides)
    return data


@pytest.fixture
def client():
    return Client()


@pytest.fixture(autouse=True)
def pass_turnstile():
    with patch("contact.views.verify_turnstile", return_value=True) as mocked:
        yield mocked


@pytest.mark.django_db
def test_unexpected_errors_stay_json(client):
    with patch("contact.views.rate_limited", side_effect=RuntimeError("boom")):
        response = client.post("/api/contact/", contact_payload(), content_type="application/json")
    assert response.status_code == 500
    assert response.json()["status"] == "error"
    assert "boom" not in response.content.decode()


@pytest.mark.django_db
def test_email_failure_keeps_the_enquiry_and_returns_accepted(client):
    with patch("contact.services.EmailMessage.send", side_effect=OSError("smtp down")):
        response = client.post("/api/contact/", contact_payload(), content_type="application/json")
    assert response.status_code == 201
    assert response.json()["status"] == "accepted"
    assert Enquiry.objects.count() == 1
    assert mail.outbox == []
    assert "smtp down" not in response.content.decode()


def test_contact_recipients_follow_the_public_routing():
    firm = load_firm()
    assert enquiry_recipients() == [firm["email"], firm["consultationsEmail"]]
    assert consultation_recipients() == [firm["consultationsEmail"]]


@pytest.mark.django_db
def test_contact_delivers_to_both_enquiry_inboxes(client):
    response = client.post("/api/contact/", contact_payload(), content_type="application/json")
    assert response.status_code == 201
    assert response.json()["status"] == "accepted"
    assert Enquiry.objects.filter(kind=Enquiry.Kind.CONTACT).count() == 1
    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == enquiry_recipients()
    assert mail.outbox[0].reply_to == ["sender@example.com"]
    assert "@" in load_firm()["email"]


@pytest.mark.django_db
def test_contact_rejects_invalid_payload(client, pass_turnstile):
    response = client.post(
        "/api/contact/",
        contact_payload(email="not-an-email", message="short"),
        content_type="application/json",
    )
    assert response.status_code == 400
    body = response.json()
    assert "email" in body["errors"]
    assert body["errors"]["message"][0] == "Write at least a sentence so we know how to help."
    assert Enquiry.objects.count() == 0
    assert mail.outbox == []
    pass_turnstile.assert_not_called()


@pytest.mark.django_db
def test_honeypot_is_accepted_without_email(client, pass_turnstile):
    response = client.post(
        "/api/contact/",
        contact_payload(companyWebsite="https://spam.invalid"),
        content_type="application/json",
    )
    assert response.status_code == 200
    assert response.json()["status"] == "accepted"
    assert Enquiry.objects.count() == 0
    assert mail.outbox == []
    pass_turnstile.assert_not_called()


@pytest.mark.django_db
def test_turnstile_failure(client):
    with patch("contact.views.verify_turnstile", return_value=False):
        response = client.post("/api/contact/", contact_payload(), content_type="application/json")
    assert response.status_code == 400
    assert "turnstileToken" in response.json()["errors"]
    assert mail.outbox == []


@pytest.mark.django_db
def test_contact_is_limited_to_five_an_hour(client):
    for _ in range(5):
        response = client.post("/api/contact/", contact_payload(), content_type="application/json")
        assert response.status_code == 201
    blocked = client.post("/api/contact/", contact_payload(), content_type="application/json")
    assert blocked.status_code == 429
    assert blocked["Retry-After"] == "3600"
    assert Enquiry.objects.count() == 5


@pytest.mark.django_db
def test_old_rate_hits_do_not_count(client):
    digest = hash_ip("127.0.0.1")
    for _ in range(5):
        hit = RateHit.objects.create(scope=Enquiry.Kind.CONTACT, ip_hash=digest)
        RateHit.objects.filter(pk=hit.pk).update(created_at=timezone.now() - timedelta(hours=2))
    response = client.post("/api/contact/", contact_payload(), content_type="application/json")
    assert response.status_code == 201


@pytest.mark.django_db
@pytest.mark.parametrize("topic", ["tax", "bookkeeping", "internal-audit"])
def test_booking_request(client, topic):
    response = client.post(
        "/api/bookings/", booking_payload(topic=topic), content_type="application/json"
    )
    assert response.status_code == 201
    enquiry = Enquiry.objects.get(kind=Enquiry.Kind.BOOKING)
    assert enquiry.mode == "video"
    assert enquiry.topic == topic
    assert mail.outbox[0].subject == "Consultation request"
    assert mail.outbox[0].to == consultation_recipients()


@pytest.mark.django_db
def test_booking_acknowledges_the_visitor(client):
    response = client.post("/api/bookings/", booking_payload(), content_type="application/json")
    assert response.status_code == 201
    assert len(mail.outbox) == 2
    firm_mail, visitor_mail = mail.outbox
    assert firm_mail.to == consultation_recipients()
    assert visitor_mail.to == ["sender@example.com"]
    assert visitor_mail.subject == "We received your consultation request"
    body = visitor_mail.body
    assert "received" in body.lower()
    assert "Video" in body
    assert "Tax" in body
    assert "not a confirmed appointment" in body
    # Replies go to the practice, not back to the visitor's own mailbox.
    assert visitor_mail.reply_to == consultation_recipients()


@pytest.mark.django_db
def test_booking_succeeds_when_the_acknowledgement_fails(client):
    with patch(
        "contact.services._send_booking_acknowledgement", side_effect=OSError("mail down")
    ):
        response = client.post(
            "/api/bookings/", booking_payload(), content_type="application/json"
        )
    assert response.status_code == 201
    assert Enquiry.objects.count() == 1
    # The firm was still notified; only the visitor's copy failed.
    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == consultation_recipients()


@pytest.mark.django_db
def test_contact_enquiry_does_not_acknowledge_the_visitor(client):
    response = client.post("/api/contact/", contact_payload(), content_type="application/json")
    assert response.status_code == 201
    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == enquiry_recipients()


@pytest.mark.django_db
def test_booking_rejects_a_past_date(client):
    response = client.post(
        "/api/bookings/",
        booking_payload(preferredDate="2020-01-01"),
        content_type="application/json",
    )
    assert response.status_code == 400
    assert "preferredDate" in response.json()["errors"]
    assert mail.outbox == []
