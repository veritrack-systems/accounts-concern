"""2f: PostgreSQL row-level security policies.

Run with RLS_DATABASE_URL pointing at a restricted, NOBYPASSRLS role. The
session-scoped fixture grants that role access to the freshly created test DB.
"""

import os

import pytest

from clients.models import ClientCompany

# --- PostgreSQL row-level security ------------------------------------------------

RESTRICTED_URL = os.environ.get("RLS_DATABASE_URL", "")


def _restricted_connection_configured() -> bool:
    return bool(RESTRICTED_URL)


@pytest.mark.django_db(transaction=True)
@pytest.mark.skipif(
    not _restricted_connection_configured(),
    reason="Set RLS_DATABASE_URL to a restricted, non-superuser PostgreSQL role.",
)
def test_rls_blocks_cross_tenant_reads_for_the_restricted_role(client_a, client_b):
    """The restricted role cannot bypass policies. It sees only the client ids
    set on the session, and none when the setting is absent."""
    import psycopg


    ClientCompany.objects.create(client=client_a, legal_name="Alpha Trading")
    ClientCompany.objects.create(client=client_b, legal_name="Beta Trading")

    with psycopg.connect(RESTRICTED_URL, autocommit=True) as restricted:
        with restricted.cursor() as cursor:
            cursor.execute("SELECT set_config('app.client_ids', %s, false)", [str(client_a.pk)])
            cursor.execute("SELECT legal_name FROM clients_clientcompany ORDER BY legal_name")
            rows = [row[0] for row in cursor.fetchall()]
            assert rows == ["Alpha Trading"], rows

            cursor.execute("SELECT set_config('app.client_ids', '', false)")
            cursor.execute("SELECT count(*) FROM clients_clientcompany")
            assert cursor.fetchone()[0] == 0


@pytest.mark.django_db(transaction=True)
@pytest.mark.skipif(
    not _restricted_connection_configured(),
    reason="Set RLS_DATABASE_URL to a restricted, non-superuser PostgreSQL role.",
)
def test_rls_cannot_be_bypassed_by_the_restricted_role(client_a, client_b):
    import psycopg

    from clients.models import ClientCompany

    ClientCompany.objects.create(client=client_a, legal_name="Alpha Trading")
    ClientCompany.objects.create(client=client_b, legal_name="Beta Trading")
    with psycopg.connect(RESTRICTED_URL, autocommit=True) as restricted:
        with restricted.cursor() as cursor:
            # A non-owner role has no BYPASSRLS and cannot turn the policy off.
            cursor.execute(
                "SELECT rolbypassrls, rolsuper FROM pg_roles WHERE rolname = current_user"
            )
            bypass, superuser = cursor.fetchone()
            assert bypass is False and superuser is False
            cursor.execute("SELECT set_config('app.client_ids', %s, false)", [str(client_b.pk)])
            cursor.execute("SELECT count(*) FROM clients_clientcompany")
            # Only Beta's row is visible; Alpha is filtered by the policy.
            assert cursor.fetchone()[0] == 1
