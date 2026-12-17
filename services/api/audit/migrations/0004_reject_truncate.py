"""Reject TRUNCATE of the append-only audit table.

The 0002 trigger rejects UPDATE and DELETE per row, but TRUNCATE bypasses row
triggers entirely. PostgreSQL allows a statement-level BEFORE TRUNCATE trigger,
which is installed here so ``TRUNCATE audit_auditlog`` fails like the other
mutation paths. Django's test flush needs to truncate tables between
transactional tests; only the table owner with the development/test
``app.audit_allow_truncate`` setting set by ``clients.apps`` can opt out, so an
application connection and a restricted role cannot.
"""

from django.db import migrations

INSTALL = """
CREATE OR REPLACE FUNCTION audit_log_reject_truncate() RETURNS trigger AS $$
BEGIN
    IF current_setting('app.audit_allow_truncate', true) = 'on'
       AND current_user = (SELECT pg_get_userbyid(relowner)
                           FROM pg_class WHERE oid = TG_RELID) THEN
        RETURN NULL;
    END IF;
    RAISE EXCEPTION 'audit_log is append-only: %% is not permitted', TG_OP
        USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_no_truncate ON audit_auditlog;
CREATE TRIGGER audit_log_no_truncate
    BEFORE TRUNCATE ON audit_auditlog
    FOR EACH STATEMENT EXECUTE FUNCTION audit_log_reject_truncate();
"""

UNINSTALL = """
DROP TRIGGER IF EXISTS audit_log_no_truncate ON audit_auditlog;
DROP FUNCTION IF EXISTS audit_log_reject_truncate();
"""


def install(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    schema_editor.execute(INSTALL)


def uninstall(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    schema_editor.execute(UNINSTALL)


class Migration(migrations.Migration):
    dependencies = [("audit", "0003_alter_auditlog_actor_alter_auditlog_client")]
    operations = [migrations.RunPython(install, uninstall)]
