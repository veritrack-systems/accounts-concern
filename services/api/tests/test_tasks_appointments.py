"""2e: task visibility, appointment booking and .ics export."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from audit.models import AuditAction, AuditLog
from tasks.ics import build_ics
from tasks.models import Appointment, Task

ACCRA = ZoneInfo("Africa/Accra")


@pytest.mark.django_db
def test_client_cannot_see_staff_only_tasks(api_client, client_user, staff, staff_assigned, client_a, membership_a):
    Task.objects.create(client=client_a, title="Internal review", client_visible=False, created_by=staff)
    visible = Task.objects.create(client=client_a, title="Send bank statements", client_visible=True)
    api_client.force_login(client_user)
    tasks = api_client.get("/api/tasks/").json()["tasks"]
    assert [item["id"] for item in tasks] == [str(visible.pk)]


@pytest.mark.django_db
def test_appointment_is_booked_in_accra_and_reported_in_both_zones(api_client, client_user, client_a, membership_a):
    api_client.force_login(client_user)
    start = datetime(2027, 3, 1, 9, 0, tzinfo=ACCRA)
    end = start + timedelta(hours=1)
    response = api_client.post(
        "/api/appointments/",
        {
            "client": str(client_a.pk),
            "start": start.isoformat(),
            "end": end.isoformat(),
            "mode": "video",
        },
        content_type="application/json",
    )
    assert response.status_code == 201, response.content
    payload = response.json()["appointment"]
    assert payload["start_utc"].startswith("2027-03-01T09:00:00")
    assert payload["start_accra"].startswith("2027-03-01T09:00:00+00:00")
    assert AuditLog.objects.filter(action=AuditAction.APPOINTMENT_CREATED).exists()


@pytest.mark.django_db
def test_double_booking_a_staff_member_is_refused(api_client, staff, staff_assigned, client_user, client_a, membership_a):
    start = datetime(2027, 4, 1, 10, 0, tzinfo=ACCRA)
    Appointment.objects.create(
        client=client_a, staff=staff, start=start, end=start + timedelta(hours=1), created_by=staff
    )
    api_client.force_login(client_user)
    response = api_client.post(
        "/api/appointments/",
        {
            "client": str(client_a.pk),
            "staff": str(staff.pk),
            "start": start.isoformat(),
            "end": (start + timedelta(minutes=30)).isoformat(),
        },
        content_type="application/json",
    )
    assert response.status_code == 409


@pytest.mark.django_db
def test_ics_is_valid_and_uses_utc():
    from django.utils import timezone

    from tests.conftest import make_mfa_user

    client = __import__("clients.models", fromlist=["Client"]).Client.objects.create(display_name="Alpha")
    staff = make_mfa_user("ics@example.com")
    appointment = Appointment.objects.create(
        client=client,
        staff=staff,
        start=datetime(2027, 5, 1, 14, 0, tzinfo=ACCRA),
        end=datetime(2027, 5, 1, 15, 0, tzinfo=ACCRA),
    )
    payload = build_ics(appointment)
    assert payload.startswith("BEGIN:VCALENDAR")
    assert "DTSTART:20270501T140000Z" in payload
    assert "DTEND:20270501T150000Z" in payload
    assert payload.endswith("END:VCALENDAR\r\n")
    _ = timezone


@pytest.mark.django_db
def test_ics_endpoint_serves_text_calendar(api_client, client_user, client_a, membership_a):
    appointment = Appointment.objects.create(
        client=client_a,
        start=datetime(2027, 6, 1, 9, 0, tzinfo=ACCRA),
        end=datetime(2027, 6, 1, 10, 0, tzinfo=ACCRA),
    )
    api_client.force_login(client_user)
    response = api_client.get(f"/api/appointments/{appointment.pk}/ics/")
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/calendar")
    assert b"BEGIN:VEVENT" in response.content
