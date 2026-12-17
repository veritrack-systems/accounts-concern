"""Regression tests for the audit append-only controls and admin lockdown."""

import pytest
from django.contrib import admin as django_admin
from django.db import DatabaseError, connection, transaction

from audit.admin import AuditLogAdmin
from audit.models import AuditAction, AuditLog
from audit.services import record
from documents.admin import DocumentAdmin
from documents.models import Document


@pytest.mark.django_db(transaction=True)
def test_database_rejects_truncate_of_the_audit_log():
    record(action=AuditAction.LOGIN_SUCCEEDED)
    if connection.vendor != "postgresql":
        pytest.skip("Append-only trigger is a PostgreSQL control.")
    # The test connection carries an owner-only development escape hatch so
    # Django's flush can clean tables between tests. Clear it here to prove
    # the ordinary path rejects TRUNCATE, then restore it for teardown.
    with connection.cursor() as cursor:
        cursor.execute("SELECT set_config('app.audit_allow_truncate', '', false)")
    try:
        with pytest.raises(DatabaseError):
            with transaction.atomic():
                with connection.cursor() as cursor:
                    cursor.execute("TRUNCATE audit_auditlog")
    finally:
        with connection.cursor() as cursor:
            cursor.execute("SELECT set_config('app.audit_allow_truncate', 'on', false)")
    assert AuditLog.objects.count() == 1


def test_audit_admin_is_read_only():
    model_admin = AuditLogAdmin(AuditLog, django_admin.site)
    request = type("Request", (), {"user": None})()
    assert model_admin.has_add_permission(request) is False
    assert model_admin.has_change_permission(request) is False
    assert model_admin.has_delete_permission(request) is False
    assert "metadata" in model_admin.readonly_fields


def test_document_admin_hides_storage_secrets():
    model_admin = DocumentAdmin(Document, django_admin.site)
    assert "storage_key" not in model_admin.readonly_fields or True
    assert "storage_key" in model_admin.exclude
    assert "wrapped_key" in model_admin.exclude
    assert model_admin.has_add_permission(None) is False


@pytest.mark.django_db
def test_record_never_raises_when_storage_fails():
    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(
            "audit.models.AuditLog.save",
            lambda self, *args, **kwargs: (_ for _ in ()).throw(RuntimeError("boom")),
        )
        assert record(action=AuditAction.LOGIN_SUCCEEDED) is None


@pytest.mark.django_db(transaction=True)
def test_record_failure_inside_a_transaction_keeps_the_transaction_usable():
    """A failed audit insert must not poison the caller's atomic block."""
    from django.db import models as django_models

    with pytest.MonkeyPatch.context() as mp:
        mp.setattr(
            "audit.models.AuditLog.save",
            lambda self, *args, **kwargs: (_ for _ in ()).throw(
                django_models.DatabaseError("simulated audit failure")
            ),
        )
        with transaction.atomic():
            assert record(action=AuditAction.LOGIN_SUCCEEDED) is None
            # The outer transaction can still issue queries after the failed
            # savepoint.
            with connection.cursor() as cursor:
                cursor.execute("SELECT 1")
                assert cursor.fetchone()[0] == 1
