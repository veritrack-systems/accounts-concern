from django.apps import AppConfig


class ClientsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "clients"

    def ready(self):
        # Row-level security is FORCEd on the client-owned tables (migration
        # 0003), which subjects the table owner to its policies. Local
        # development and the test suite connect as that owner and create rows
        # directly through the ORM (fixtures, seed_demo_portal, the test
        # flush), where no per-request RLS context exists. Mark that connection
        # with an owner-only bypass GUC; PostgreSQL honours it only for the
        # table owner, so the restricted-role RLS tests (separate connection,
        # non-owner) and production (which never sets the GUC) are unaffected.
        import sys

        from django.conf import settings
        from django.db.backends.signals import connection_created

        # Never enable the owner bypass or the truncate escape hatch outside
        # local development/tests.
        if not (settings.DEBUG or "pytest" in sys.modules):
            return

        def _set_development_rls_default(sender, connection, **kwargs):
            if connection.vendor != "postgresql":
                return
            try:
                with connection.cursor() as cursor:
                    cursor.execute("SELECT set_config('app.rls_owner_bypass', 'on', false)")
                    # Django's test flush TRUNCATEs every table; the audit
                    # append-only trigger refuses unless this owner-only
                    # development flag is present.
                    cursor.execute("SELECT set_config('app.audit_allow_truncate', 'on', false)")
            except Exception:  # pragma: no cover - connection may not be ready
                pass

        connection_created.connect(
            _set_development_rls_default,
            weak=False,
            dispatch_uid="clients.development_rls_default",
        )
