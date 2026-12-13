"""2f: append-only audit, partner-only viewer/export, dashboard, tax-rule auditing."""

from datetime import date
from decimal import Decimal

import pytest
from django.db import DatabaseError, connection, transaction

from audit.models import AuditAction, AuditLog
from audit.services import record
from tax.admin import TaxRuleAdmin
from tax.models import TaxRule
from tests.conftest import make_user


def make_rule(**overrides):
    fields = {
        "name": "Test levy",
        "code": "test-levy",
        "rate": Decimal("7.125"),
        "basis": "Taxable value",
        "effective_from": date(2026, 1, 1),
    }
    return TaxRule(**(fields | overrides))


@pytest.mark.django_db
def test_audit_rows_cannot_be_updated_or_deleted_in_python():
    entry = record(action=AuditAction.LOGIN_SUCCEEDED, metadata={"role": "client"})
    entry.metadata = {"tampered": True}
    with pytest.raises(ValueError):
        entry.save()
    with pytest.raises(ValueError):
        entry.delete()


@pytest.mark.django_db(transaction=True)
def test_database_rejects_update_and_delete():
    entry = record(action=AuditAction.LOGIN_SUCCEEDED)
    if connection.vendor != "postgresql":
        pytest.skip("Append-only trigger is a PostgreSQL control.")
    with pytest.raises(DatabaseError):
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute(
                    "UPDATE audit_auditlog SET action = 'login.failed' WHERE id = %s",
                    [str(entry.pk)],
                )
    with pytest.raises(DatabaseError):
        with transaction.atomic():
            with connection.cursor() as cursor:
                cursor.execute("DELETE FROM audit_auditlog WHERE id = %s", [str(entry.pk)])
    assert AuditLog.objects.filter(pk=entry.pk).exists()


@pytest.mark.django_db
def test_metadata_strips_secrets_and_figures():
    entry = record(
        action=AuditAction.DOCUMENT_UPLOADED,
        metadata={
            "password": "hunter2",
            "access_token": "secret",
            "tin": "123456",
            "amount": 5000,
            "category": "tax",
        },
    )
    assert entry.metadata == {"category": "tax"}


@pytest.mark.django_db
def test_only_a_partner_can_read_the_audit_log(api_client, partner, manager, staff):
    record(action=AuditAction.LOGIN_SUCCEEDED, actor=partner)
    api_client.force_login(manager)
    assert api_client.get("/api/audit/").status_code == 403
    api_client.force_login(staff)
    assert api_client.get("/api/audit/").status_code == 403
    api_client.force_login(partner)
    assert api_client.get("/api/audit/").status_code == 200


@pytest.mark.django_db
def test_only_a_partner_can_export_and_it_is_audited(api_client, partner, manager):
    record(action=AuditAction.LOGIN_SUCCEEDED, actor=partner)
    api_client.force_login(manager)
    assert api_client.get("/api/audit/export/").status_code == 403
    api_client.force_login(partner)
    response = api_client.get("/api/audit/export/")
    assert response.status_code == 200
    assert response["Content-Type"].startswith("text/csv")
    assert b"timestamp,actor" in response.content
    assert AuditLog.objects.filter(action=AuditAction.AUDIT_EXPORTED).exists()


@pytest.mark.django_db
def test_audit_filters(api_client, partner):
    record(action=AuditAction.LOGIN_SUCCEEDED, object_type="alpha")
    record(action=AuditAction.LOGOUT, object_type="beta")
    api_client.force_login(partner)
    events = api_client.get("/api/audit/?action=logout").json()["events"]
    assert [event["action"] for event in events] == ["logout"]


@pytest.mark.django_db
def test_staff_dashboard_counts(api_client, staff, staff_assigned, client_a):
    api_client.force_login(staff)
    response = api_client.get("/api/dashboard/")
    assert response.status_code == 200
    assert response.json()["clients"] == 1
    # Clients cannot see the staff dashboard.
    client_user = make_user("dash-client@example.com")
    api_client.force_login(client_user)
    assert api_client.get("/api/dashboard/").status_code == 403


# --- tax-rule auditing ------------------------------------------------------------


@pytest.mark.django_db
def test_tax_rule_edit_via_admin_is_audited(rf, partner):
    admin_instance = TaxRuleAdmin(TaxRule, __import__("django.contrib.admin", fromlist=["site"]).site)
    rule = make_rule()
    rule.save()
    request = rf.post("/manage-internal/tax/taxrule/add/")
    request.user = partner

    class Form:
        changed_data = ["rate"]

    admin_instance.save_model(request, rule, Form(), change=True)
    entries = AuditLog.objects.filter(object_type="tax_rule")
    assert entries.exists()
    entry = entries.latest("created_at")
    assert entry.action == AuditAction.TAX_RULE_UPDATED
    assert entry.metadata["rule_code"] == "test-levy"
    assert entry.actor == partner


@pytest.mark.django_db
def test_tax_rule_delete_via_admin_is_audited(rf, partner):
    from django.contrib import admin as django_admin

    admin_instance = TaxRuleAdmin(TaxRule, django_admin.site)
    rule = make_rule(code="delete-me")
    rule.save()
    request = rf.post("/manage-internal/tax/taxrule/delete/")
    request.user = partner
    admin_instance.delete_model(request, rule)
    assert AuditLog.objects.filter(action=AuditAction.TAX_RULE_DELETED).exists()


@pytest.mark.django_db
def test_tax_rule_audit_never_stores_the_rate_at_creation_via_signal():
    # The admin records the rate; the raw model does not invent an audit row,
    # which keeps scripts and migrations from writing noise.
    make_rule(code="silent").save()
    assert not AuditLog.objects.filter(object_type="tax_rule").exists()


@pytest.mark.django_db(transaction=True)
def test_deleting_a_user_keeps_history_without_rewriting_audit_rows():
    from tests.conftest import make_user

    user = make_user("deletable@example.com")
    record(action=AuditAction.LOGIN_SUCCEEDED, actor=user)
    entry = AuditLog.objects.get(actor=user)
    email_snapshot = entry.actor_email
    assert email_snapshot == user.email

    user.delete()
    # The row survives; the actor column may be gone but the snapshot remains.
    survivor = AuditLog.objects.get(pk=entry.pk)
    assert survivor.actor_email == email_snapshot


@pytest.mark.django_db
def test_client_dashboard_is_scoped_and_counts(api_client, client_user, client_a, membership_a, staff, staff_assigned):
    from clients.models import ClientRequest
    from tasks.models import Task

    ClientRequest.objects.create(client=client_a, title="Upload bank statements", created_by=staff)
    Task.objects.create(
        client=client_a, title="Send payslips", client_visible=True, created_by=staff
    )
    # A client-visible task on a client this user does not belong to must not leak.
    from clients.models import Client

    other = Client.objects.create(display_name="Other Co")
    Task.objects.create(
        client=other, title="Secret task", client_visible=True, created_by=staff
    )

    api_client.force_login(client_user)
    response = api_client.get("/api/client-dashboard/")
    assert response.status_code == 200
    body = response.json()
    assert body["counts"]["open_requests"] == 1
    assert body["counts"]["open_tasks"] == 1
    assert body["requests"][0]["title"] == "Upload bank statements"
    assert all(item["client"] == client_a.display_name for item in body["requests"])
    assert all(item["title"] != "Secret task" for item in body["tasks"])
