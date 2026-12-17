"""The demo seed command, and the guard that keeps it off a deployed host.

Every account it creates shares one known password, so a run against production
would hand out working logins. The DEBUG check is the only thing preventing
that, and these tests pin it.
"""

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection

from accounts.management.commands.seed_demo_portal import _is_local_db
from accounts.models import Role, User
from clients.models import Client, ClientMembership, StaffAssignment


@pytest.mark.parametrize(
    "host",
    ["localhost", "127.0.0.1", "::1", "db", "postgres.local", "", "/var/run/postgresql"],
)
def test_is_local_db_accepts_loopback_and_socket_hosts(host):
    assert _is_local_db(host)


@pytest.mark.parametrize(
    "host",
    [
        "ep-example-pooler.eu-central-1.aws.neon.tech",
        "db.example.com",
        "accounts.internal.invalid",
    ],
)
def test_is_local_db_rejects_remote_hosts(host):
    assert not _is_local_db(host)


@pytest.mark.django_db
def test_it_refuses_to_run_against_a_non_local_database(settings, monkeypatch):
    settings.DEBUG = True
    monkeypatch.setitem(connection.settings_dict, "HOST", "ep-example.neon.tech")
    monkeypatch.delenv("SEED_ALLOW_NONLOCAL", raising=False)
    with pytest.raises(CommandError, match="not local"):
        call_command("seed_demo_portal")
    assert User.objects.count() == 0


@pytest.mark.django_db
def test_it_refuses_to_run_with_debug_off(settings):
    settings.DEBUG = False
    with pytest.raises(CommandError, match="DEBUG"):
        call_command("seed_demo_portal")
    assert User.objects.count() == 0


@pytest.mark.django_db
def test_it_creates_one_account_per_role_and_staff_enrol_a_factor(settings):
    settings.DEBUG = True
    call_command("seed_demo_portal")

    assert User.objects.count() == 5
    roles = set(User.objects.values_list("role", flat=True))
    assert roles == {Role.PARTNER, Role.MANAGER, Role.STAFF, Role.CLIENT}

    # Staff must hold a second factor or the portal refuses them at sign-in.
    for user in User.objects.exclude(role=Role.CLIENT):
        assert user.has_mfa, user.email

    client = User.objects.get(email="client@example.com")
    assert client.check_password("portal-demo-2026")
    assert client.is_email_verified


@pytest.mark.django_db
def test_it_is_safe_to_run_twice(settings):
    settings.DEBUG = True
    call_command("seed_demo_portal")
    first = (
        User.objects.count(),
        Client.objects.count(),
        ClientMembership.objects.count(),
        StaffAssignment.objects.count(),
    )
    call_command("seed_demo_portal")
    assert (
        User.objects.count(),
        Client.objects.count(),
        ClientMembership.objects.count(),
        StaffAssignment.objects.count(),
    ) == first


@pytest.mark.django_db
def test_the_client_accounts_hold_different_scopes(settings):
    """One client sees one company, the other sees two, so the client switcher
    and the scoping are both visible while testing."""
    settings.DEBUG = True
    call_command("seed_demo_portal")
    from clients.tenancy import clients_for_user

    one = User.objects.get(email="client@example.com")
    two = User.objects.get(email="client2@example.com")
    assert clients_for_user(one).count() == 1
    assert clients_for_user(two).count() == 2
