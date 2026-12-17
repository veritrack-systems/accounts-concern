"""Harden row-level security and index the client manager lookup.

Migration 0002 enabled RLS but left it decorative: the application connects as
the table owner, and PostgreSQL exempts table owners from RLS unless the table
is FORCEd. This migration forces RLS on every client-owned table so the owner
is subject to the policies too, and rewrites each policy with a
development/test-only owner wildcard.

The bypass (``app.rls_owner_bypass = 'on'``) is honoured only when
``current_user`` is the table owner. ``clients.apps.ClientsConfig.ready`` sets
that default for local development and pytest connections, where no
per-request RLS context is wired yet. A restricted role cannot use it: setting
the GUC has no effect because the role is not the owner. Production connections
receive no bypass and must set the real session context; the restricted-role
RLS tests connect separately and prove the policy itself.

The foreign-key column already has an automatic index; the explicit index
mirrors ``Client.Meta.indexes`` so a future key/index cleanup does not
accidentally drop the lookup path for ``clients_for_user``.
"""

from django.db import migrations, models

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
    "documents_documentrequestitem": ("request_id", "clients_clientrequest"),
    "messaging_message": ("thread_id", "messaging_thread"),
}

MEMBERSHIP_TABLES = ["clients_clientmembership", "clients_staffassignment"]
POLICY = "{table}_client_isolation"


def _owner_bypass(table: str, *, wildcard: bool) -> str:
    if not wildcard:
        return ""
    return (
        "(current_setting('app.rls_owner_bypass', true) = 'on'"
        " AND current_user = (SELECT pg_get_userbyid(relowner)"
        f" FROM pg_class WHERE oid = '{table}'::regclass))"
    )


def _direct_sql(table: str, *, wildcard: bool = True) -> str:
    policy = POLICY.format(table=table)
    return f"""
ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS {policy} ON {table};
CREATE POLICY {policy} ON {table}
    USING (
        client_id = ANY (
            string_to_array(current_setting('app.client_ids', true), ',')::uuid[]
        ) OR {_owner_bypass(table, wildcard=wildcard) or 'false'}
    );
"""


def _membership_sql(table: str, *, wildcard: bool = True) -> str:
    policy = POLICY.format(table=table)
    return f"""
ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS {policy} ON {table};
CREATE POLICY {policy} ON {table}
    USING (
        client_id = ANY (
            string_to_array(current_setting('app.client_ids', true), ',')::uuid[]
        ) OR {_owner_bypass(table, wildcard=wildcard) or 'false'}
        OR user_id::text = current_setting('app.user_id', true)
    );
"""


def _indirect_sql(table: str, column: str, parent: str, *, wildcard: bool = True) -> str:
    policy = POLICY.format(table=table)
    owner = _owner_bypass(table, wildcard=wildcard)
    prefix = f"{owner} OR " if owner else ""
    return f"""
ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS {policy} ON {table};
CREATE POLICY {policy} ON {table}
    USING (
        {prefix}{column} IN (
            SELECT id FROM {parent}
            WHERE client_id = ANY (
                string_to_array(current_setting('app.client_ids', true), ',')::uuid[]
            )
        )
    );
"""


def _attachment_sql(*, wildcard: bool = True) -> str:
    policy = POLICY.format(table="messaging_messageattachment")
    owner = _owner_bypass("messaging_messageattachment", wildcard=wildcard)
    prefix = f"{owner} OR " if owner else ""
    return f"""
ALTER TABLE messaging_messageattachment ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS {policy} ON messaging_messageattachment;
CREATE POLICY {policy} ON messaging_messageattachment
    USING (
        {prefix}message_id IN (
            SELECT m.id FROM messaging_message m
            JOIN messaging_thread t ON t.id = m.thread_id
            WHERE t.client_id = ANY (
                string_to_array(current_setting('app.client_ids', true), ',')::uuid[]
            )
        )
    );
"""


def _all_tables() -> list[str]:
    return DIRECT_TABLES + list(INDIRECT) + ["messaging_messageattachment"]


def _rewrite_policies(schema_editor, *, wildcard: bool) -> None:
    for table in DIRECT_TABLES:
        if table in MEMBERSHIP_TABLES:
            schema_editor.execute(_membership_sql(table, wildcard=wildcard))
        else:
            schema_editor.execute(_direct_sql(table, wildcard=wildcard))
    for table, (column, parent) in INDIRECT.items():
        schema_editor.execute(_indirect_sql(table, column, parent, wildcard=wildcard))
    schema_editor.execute(_attachment_sql(wildcard=wildcard))


def harden(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    _rewrite_policies(schema_editor, wildcard=True)
    for table in _all_tables():
        schema_editor.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY;")


def unharden(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    for table in _all_tables():
        schema_editor.execute(f"ALTER TABLE {table} NO FORCE ROW LEVEL SECURITY;")
    _rewrite_policies(schema_editor, wildcard=False)


class Migration(migrations.Migration):
    dependencies = [
        ("clients", "0002_row_level_security"),
        ("documents", "0001_initial"),
        ("messaging", "0001_initial"),
        ("tasks", "0001_initial"),
    ]

    operations = [
        migrations.AddIndex(
            model_name="client",
            index=models.Index(
                fields=["assigned_manager"], name="clients_client_manager_idx"
            ),
        ),
        migrations.RunPython(harden, unharden),
    ]
