"""Force-RLS / migration checks independent of the restricted-role suite."""

import pytest
from django.db import connection

TABLES = [
    "clients_clientcompany",
    "clients_clientmembership",
    "clients_staffassignment",
    "clients_clientrequest",
    "documents_document",
    "messaging_thread",
    "tasks_task",
    "tasks_appointment",
    "documents_documentrequestitem",
    "messaging_message",
    "messaging_messageattachment",
]


@pytest.mark.django_db
def test_force_row_level_security_is_enabled_on_client_owned_tables():
    if connection.vendor != "postgresql":
        pytest.skip("PostgreSQL-only control.")
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT relname, relrowsecurity, relforcerowsecurity "
            "FROM pg_class WHERE relname = ANY(%s)",
            [TABLES],
        )
        rows = {name: (enabled, forced) for name, enabled, forced in cursor.fetchall()}
    assert set(rows) == set(TABLES)
    for table, (enabled, forced) in rows.items():
        assert enabled is True, table
        assert forced is True, table


@pytest.mark.django_db
def test_client_assigned_manager_has_an_index():
    if connection.vendor != "postgresql":
        pytest.skip("PostgreSQL-only control.")
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT indexname FROM pg_indexes WHERE tablename = 'clients_client'"
        )
        names = {row[0] for row in cursor.fetchall()}
    assert "clients_client_manager_idx" in names
