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
def test_membership_grant_is_audited(api_client, partner, client_a, client_user):
    from audit.models import AuditAction, AuditLog

    api_client.force_login(partner)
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


# --- company CRUD -----------------------------------------------------------------


@pytest.mark.django_db
def test_staff_can_create_edit_and_delete_a_company(api_client, staff, staff_assigned, client_a):
    from clients.models import ClientCompany

    api_client.force_login(staff)
    created = api_client.post(
        f"/api/clients/{client_a.pk}/companies/",
        {"legal_name": "Alpha Trading Ltd", "reg_no": "CS12345", "year_end": "12-31"},
        content_type="application/json",
    )
    assert created.status_code == 201
    company_id = created.json()["company"]["id"]

    edited = api_client.patch(
        f"/api/companies/{company_id}/",
        {"industry": "Logistics"},
        content_type="application/json",
    )
    assert edited.status_code == 200
    assert ClientCompany.objects.get(pk=company_id).industry == "Logistics"

    removed = api_client.delete(f"/api/companies/{company_id}/")
    assert removed.status_code == 204
    assert not ClientCompany.objects.filter(pk=company_id).exists()


@pytest.mark.django_db
def test_a_client_cannot_touch_company_records(api_client, client_user, client_a, membership_a):
    from clients.models import ClientCompany

    company = ClientCompany.objects.create(client=client_a, legal_name="Alpha Trading Ltd")
    api_client.force_login(client_user)
    assert api_client.patch(
        f"/api/companies/{company.pk}/", {"industry": "X"}, content_type="application/json"
    ).status_code == 403
    assert api_client.delete(f"/api/companies/{company.pk}/").status_code == 403
    assert ClientCompany.objects.filter(pk=company.pk).exists()


@pytest.mark.django_db
def test_a_staff_member_cannot_edit_another_tenants_company(api_client, staff, client_b):
    from clients.models import ClientCompany

    company = ClientCompany.objects.create(client=client_b, legal_name="Beta Trading")
    api_client.force_login(staff)  # assigned to no client at all
    response = api_client.patch(
        f"/api/companies/{company.pk}/", {"industry": "X"}, content_type="application/json"
    )
    assert response.status_code == 404


# --- membership revocation --------------------------------------------------------


@pytest.mark.django_db
def test_membership_can_be_adjusted_and_revoked(api_client, partner, client_a, client_user, membership_a):
    from audit.models import AuditAction, AuditLog
    from clients.models import ClientMembership

    api_client.force_login(partner)
    narrowed = api_client.patch(
        f"/api/memberships/{membership_a.pk}/",
        {"can_upload": False},
        content_type="application/json",
    )
    assert narrowed.status_code == 200
    assert ClientMembership.objects.get(pk=membership_a.pk).can_upload is False

    revoked = api_client.delete(f"/api/memberships/{membership_a.pk}/")
    assert revoked.status_code == 204
    assert not ClientMembership.objects.filter(pk=membership_a.pk).exists()
    assert AuditLog.objects.filter(action=AuditAction.MEMBERSHIP_REVOKED).exists()


@pytest.mark.django_db
def test_revoking_a_membership_removes_the_clients_from_scope(api_client, partner, client_a, client_user, membership_a):
    from clients.tenancy import clients_for_user

    api_client.force_login(partner)
    api_client.delete(f"/api/memberships/{membership_a.pk}/")
    assert clients_for_user(client_user).count() == 0


@pytest.mark.django_db
def test_assignment_can_be_listed_and_removed_by_id(api_client, partner, staff, client_a):
    from clients.models import StaffAssignment

    assignment = StaffAssignment.objects.create(user=staff, client=client_a)
    api_client.force_login(partner)

    listed = api_client.get("/api/assignments/")
    assert listed.status_code == 200
    rows = listed.json()["assignments"]
    assert any(row["id"] == str(assignment.pk) for row in rows)

    removed = api_client.delete(f"/api/assignments/{assignment.pk}/")
    assert removed.status_code == 204
    assert not StaffAssignment.objects.filter(pk=assignment.pk).exists()
