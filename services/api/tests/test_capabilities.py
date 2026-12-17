"""The capabilities the session payload hands the UI.

The UI hides actions from this list, so a wrong value either hides something a
person is allowed to do or offers something that will fail. These pin the map
against the permission classes that actually enforce it.
"""

import pytest

from clients.models import ClientMembership


def caps_for(api_client, user):
    api_client.force_login(user)
    payload = api_client.get("/api/auth/session/").json()
    return payload["user"]["capabilities"]


@pytest.mark.django_db
def test_a_partner_may_do_everything(api_client, partner, client_a):
    caps = caps_for(api_client, partner)
    for key in (
        "manage_team",
        "manage_assignments",
        "create_clients",
        "view_audit",
        "unlock_users",
        "create_tasks",
        "create_requests",
        "book_for_client",
    ):
        assert caps[key] is True, key
    assert caps["upload_clients"] == [str(client_a.pk)]


@pytest.mark.django_db
def test_a_manager_manages_the_team_but_not_partner_only_actions(api_client, manager, client_a):
    from clients.models import StaffAssignment

    StaffAssignment.objects.create(user=manager, client=client_a)
    caps = caps_for(api_client, manager)
    assert caps["manage_team"] is True
    assert caps["manage_assignments"] is True
    assert caps["create_tasks"] is True
    # Partner-only.
    assert caps["create_clients"] is False
    assert caps["view_audit"] is False
    assert caps["unlock_users"] is False


@pytest.mark.django_db
def test_staff_may_not_manage_assignments(api_client, staff, client_a):
    from clients.models import StaffAssignment

    StaffAssignment.objects.create(user=staff, client=client_a)
    caps = caps_for(api_client, staff)
    assert caps["manage_team"] is True  # may open the team screen
    assert caps["manage_assignments"] is False  # but only managers assign
    assert caps["create_tasks"] is True
    assert caps["create_clients"] is False


@pytest.mark.django_db
def test_a_client_gets_no_staff_capabilities(api_client, client_user, client_a, membership_a):
    caps = caps_for(api_client, client_user)
    for key in (
        "manage_team",
        "manage_assignments",
        "create_clients",
        "view_audit",
        "unlock_users",
        "create_tasks",
        "create_requests",
        "book_for_client",
    ):
        assert caps[key] is False, key


@pytest.mark.django_db
def test_per_client_upload_and_message_grants_are_reported(api_client, client_user, client_a, client_b, membership_a):
    """A membership can allow reading while forbidding writing. The UI needs
    to know which client, not just whether *some* client allows it."""
    ClientMembership.objects.create(user=client_user, client=client_b, can_upload=False, can_message=False)
    caps = caps_for(api_client, client_user)
    assert caps["upload_clients"] == [str(client_a.pk)]
    assert caps["message_clients"] == [str(client_a.pk)]


@pytest.mark.django_db
def test_capabilities_do_not_leak_a_client_outside_scope(api_client, client_user, client_a, client_b, membership_a, membership_b):
    caps = caps_for(api_client, client_user)
    assert caps["upload_clients"] == [str(client_a.pk)]
    assert str(client_b.pk) not in caps["upload_clients"]
