"""PostgreSQL row-level security for client-owned tables.

The application always filters querysets by the caller's authorised clients.
These policies are the database-level backstop: a connection that is not the
table owner (a restricted role, which cannot bypass policies) sees only rows
whose ``client_id`` is listed in ``app.client_ids`` for the session.

The policy is deny-by-default. When ``app.client_ids`` is unset the comparison
is NULL and no row is returned. The owning role (the application's normal
connection) bypasses RLS, which is why the application's own scoping remains
authoritative; the restricted-role tests prove the policy itself works.
"""

from django.db import migrations

# A table whose client is reachable through a foreign key is handled with a
# correlated subquery rather than a denormalised column.
DIRECT_TABLES = [
    "clients_clientcompany",
    "clients_clientmembership",
    "clients_staffassignment",
    "clients_clientrequest",
    "documents_document",
    "messaging_thread",
    "tasks_task",
    "tasks_appointment",
]

INDIRECT = {
    # table: (parent column, parent table, parent key)
    "documents_documentrequestitem": ("request_id", "clients_clientrequest"),
    "messaging_message": ("thread_id", "messaging_thread"),
}

MEMBERSHIP_TABLES = ["clients_clientmembership", "clients_staffassignment"]

POLICY = "{table}_client_isolation"


def _direct_sql(table: str) -> str:
    policy = POLICY.format(table=table)
    return f"""
ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS {policy} ON {table};
CREATE POLICY {policy} ON {table}
    USING (client_id = ANY (
        string_to_array(current_setting('app.client_ids', true), ',')::uuid[]
    ));
"""


def _membership_sql(table: str) -> str:
    """Membership/assignment rows are also readable by the user they belong to."""
    policy = POLICY.format(table=table)
    return f"""
ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS {policy} ON {table};
CREATE POLICY {policy} ON {table}
    USING (
        client_id = ANY (
            string_to_array(current_setting('app.client_ids', true), ',')::uuid[]
        )
        OR user_id::text = current_setting('app.user_id', true)
    );
"""


def _indirect_sql(table: str, column: str, parent: str) -> str:
    policy = POLICY.format(table=table)
    return f"""
ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS {policy} ON {table};
CREATE POLICY {policy} ON {table}
    USING ({column} IN (
        SELECT id FROM {parent}
        WHERE client_id = ANY (
            string_to_array(current_setting('app.client_ids', true), ',')::uuid[]
        )
    ));
"""


def _attachment_sql() -> str:
    policy = POLICY.format(table="messaging_messageattachment")
    return f"""
ALTER TABLE messaging_messageattachment ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS {policy} ON messaging_messageattachment;
CREATE POLICY {policy} ON messaging_messageattachment
    USING (message_id IN (
        SELECT m.id FROM messaging_message m
        JOIN messaging_thread t ON t.id = m.thread_id
        WHERE t.client_id = ANY (
            string_to_array(current_setting('app.client_ids', true), ',')::uuid[]
        )
    ));
"""


def _all_tables() -> list[str]:
    return (
        DIRECT_TABLES
        + list(INDIRECT)
        + ["messaging_messageattachment"]
    )


def enable(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    for table in DIRECT_TABLES:
        if table in MEMBERSHIP_TABLES:
            schema_editor.execute(_membership_sql(table))
        else:
            schema_editor.execute(_direct_sql(table))
    for table, (column, parent) in INDIRECT.items():
        schema_editor.execute(_indirect_sql(table, column, parent))
    schema_editor.execute(_attachment_sql())


def disable(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    for table in _all_tables():
        schema_editor.execute(f"DROP POLICY IF EXISTS {POLICY.format(table=table)} ON {table};")
        schema_editor.execute(f"ALTER TABLE {table} DISABLE ROW LEVEL SECURITY;")


class Migration(migrations.Migration):
    dependencies = [
        ("clients", "0001_initial"),
        ("documents", "0001_initial"),
        ("messaging", "0001_initial"),
        ("tasks", "0001_initial"),
    ]
    operations = [migrations.RunPython(enable, disable)]
