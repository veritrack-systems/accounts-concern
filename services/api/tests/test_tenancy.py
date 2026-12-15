"""2b: clients, memberships, assignments, cross-tenant 404s, and RLS."""


import pytest

from accounts.models import Role
from clients.models import ClientCompany
from clients.tenancy import clients_for_user
from tests.conftest import make_mfa_user, make_user


def test_client_sees_only_their_clients(db, client_user, client_a, client_b, membership_a, membership_b):
    visible = set(clients_for_user(client_user).values_list("display_name", flat=True))
    assert visible == {"Alpha Ltd"}


def test_partner_sees_every_client(db, partner, client_a, client_b):
    assert clients_for_user(partner).count() == 2


def test_manager_sees_assigned_and_managed(db, manager, client_a, client_b):
    from clients.models import StaffAssignment

    StaffAssignment.objects.create(user=manager, client=client_a)
    client_a.assigned_manager = manager
    client_a.save(update_fields=["assigned_manager"])
    assert set(clients_for_user(manager).values_list("display_name", flat=True)) == {"Alpha Ltd"}


@pytest.mark.parametrize("role", [Role.STAFF, Role.MANAGER, Role.CLIENT])
@pytest.mark.django_db
def test_cross_tenant_client_detail_is_404(api_client, role, client_b):
    email = f"{role}-x@example.com"
    if role == Role.CLIENT:
        user = make_user(email, role=role)
    else:
        user = make_mfa_user(email, role=role)
    api_client.force_login(user)
    response = api_client.get(f"/api/clients/{client_b.pk}/")
    assert response.status_code == 404


@pytest.mark.django_db
def test_partner_can_reach_every_client(api_client, partner, client_b):
    api_client.force_login(partner)
    assert api_client.get(f"/api/clients/{client_b.pk}/").status_code == 200


@pytest.mark.django_db
def test_client_cannot_read_another_clients_companies(api_client, client_user, client_a, client_b, membership_a):
    ClientCompany.objects.create(client=client_b, legal_name="Beta Trading")
    api_client.force_login(client_user)
    response = api_client.get(f"/api/clients/{client_b.pk}/companies/")
    assert response.status_code == 404


@pytest.mark.django_db
def test_client_cannot_patch_clients(api_client, client_user, client_a, membership_a):
    api_client.force_login(client_user)
    response = api_client.patch(
        f"/api/clients/{client_a.pk}/", {"display_name": "Hacked"}, content_type="application/json"
    )
    assert response.status_code == 404


@pytest.mark.django_db
def test_membership_grant_is_audited(api_client, staff, staff_assigned, client_a, client_user):
    from audit.models import AuditAction, AuditLog

    api_client.force_login(staff)
    response = api_client.post(
        "/api/memberships/",
        {"user": str(client_user.pk), "client": str(client_a.pk)},
        content_type="application/json",
    )
    assert response.status_code == 201
    assert AuditLog.objects.filter(action=AuditAction.MEMBERSHIP_GRANTED).exists()


@pytest.mark.django_db
def test_inactive_user_has_no_client_scope(client_user, client_a, membership_a):
    client_user.is_active = False
    client_user.save(update_fields=["is_active"])
    assert clients_for_user(client_user).count() == 0
