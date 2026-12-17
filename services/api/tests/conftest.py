from __future__ import annotations

import base64
import contextlib
import os
import secrets

import pytest
from django.db import connection
from django.test import Client as DjangoTestClient
from django.utils import timezone

from accounts.models import Role, User
from clients.models import Client, ClientMembership, StaffAssignment

RESTRICTED_ROLE = os.environ.get("RLS_ROLE", "portal_restricted")


def generated_encryption_key() -> str:
    return base64.urlsafe_b64encode(secrets.token_bytes(32)).decode("ascii")


@pytest.fixture(autouse=True)
def _isolate_throttle_state():
    """Clear DRF's throttle counters between tests.

    The throttle cache is process-wide, so logins in one test would otherwise
    count against the next and produce 429s that depend on test order. The
    contact rate limit is stored in the database and is unaffected.
    """
    from django.core.cache import cache

    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api_client():
    return DjangoTestClient()  # not clients.models.Client


def make_user(email: str, *, role: str = Role.CLIENT, password: str = "correct-horse-battery") -> User:
    user = User.objects.create_user(email, name=email.split("@")[0].title(), password=password, role=role)
    user.email_verified_at = timezone.now()
    user.save(update_fields=["email_verified_at"])
    return user


def make_mfa_user(email: str, *, role: str = Role.STAFF) -> User:
    user = make_user(email, role=role)
    user.totp_secret = "JBSWY3DPEHPK3PXP"
    user.totp_confirmed = True
    user.mfa_enabled = True
    user.save(update_fields=["totp_secret_encrypted", "totp_confirmed", "mfa_enabled"])
    return user


@pytest.fixture
def partner(db):
    return make_mfa_user("partner@example.com", role=Role.PARTNER)


@pytest.fixture
def manager(db):
    return make_mfa_user("manager@example.com", role=Role.MANAGER)


@pytest.fixture
def staff(db):
    return make_mfa_user("staff@example.com", role=Role.STAFF)


@pytest.fixture
def client_user(db):
    return make_user("client@example.com", role=Role.CLIENT)


@pytest.fixture
def other_client_user(db):
    return make_user("other@example.com", role=Role.CLIENT)


@pytest.fixture
def client_a(db):
    return Client.objects.create(display_name="Alpha Ltd")


@pytest.fixture
def client_b(db):
    return Client.objects.create(display_name="Beta Ltd")


@pytest.fixture
def membership_a(client_user, client_a):
    return ClientMembership.objects.create(user=client_user, client=client_a)


@pytest.fixture
def membership_b(other_client_user, client_b):
    return ClientMembership.objects.create(user=other_client_user, client=client_b)


@pytest.fixture
def staff_assigned(staff, client_a):
    return StaffAssignment.objects.create(user=staff, client=client_a)


@pytest.fixture(scope="session")
def django_db_setup(django_db_setup, django_db_blocker):
    """After the test database is created, grant the restricted role access.

    RLS tests open a *separate* connection as a non-superuser, no-bypass role.
    That role cannot create tables or bypass policies, which is the point.
    """
    with django_db_blocker.unblock():
        if connection.vendor == "postgresql":
            with connection.cursor() as cursor:
                cursor.execute(
                    "SELECT 1 FROM pg_roles WHERE rolname = %s", [RESTRICTED_ROLE]
                )
                if cursor.fetchone():
                    dbname = connection.settings_dict["NAME"]
                    cursor.execute(f'GRANT CONNECT ON DATABASE "{dbname}" TO {RESTRICTED_ROLE}')
                    cursor.execute(f"GRANT USAGE ON SCHEMA public TO {RESTRICTED_ROLE}")
                    cursor.execute(
                        "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public "
                        f"TO {RESTRICTED_ROLE}"
                    )
                    cursor.execute(
                        "GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public "
                        f"TO {RESTRICTED_ROLE}"
                    )
    yield


@contextlib.contextmanager
def restricted_connection(url: str):
    import psycopg

    with psycopg.connect(url, autocommit=True) as conn:
        yield conn
