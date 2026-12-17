"""Account security regressions: tenant scope, step-up auth, passkeys and MFA.

Each block pins one confirmed finding so a later refactor cannot quietly
reintroduce it.
"""

from datetime import timedelta
from unittest.mock import patch

import pytest
from django.utils import timezone

from accounts.models import Passkey, RecoveryCode, Role, User
from clients.models import StaffAssignment
from tests.conftest import make_mfa_user, make_user

# --- cross-tenant user administration --------------------------------------------


@pytest.mark.django_db
def test_staff_cannot_patch_a_client_user_in_another_tenant(
    api_client, staff_assigned, membership_b
):
    """A staff member only sees client A; client B's user must be invisible."""
    target = membership_b.user
    api_client.force_login(staff_assigned.user)
    response = api_client.patch(
        f"/api/users/{target.pk}/", {"is_active": False}, content_type="application/json"
    )
    assert response.status_code == 404
    target.refresh_from_db()
    assert target.is_active is True


@pytest.mark.django_db
def test_staff_can_patch_a_client_user_in_their_own_client(
    api_client, staff_assigned, membership_a
):
    target = membership_a.user
    api_client.force_login(staff_assigned.user)
    response = api_client.patch(
        f"/api/users/{target.pk}/", {"name": "Renamed Client"}, content_type="application/json"
    )
    assert response.status_code == 200
    target.refresh_from_db()
    assert target.name == "Renamed Client"


@pytest.mark.django_db
def test_manager_cannot_manage_a_client_user_outside_their_scope(api_client, manager, membership_b):
    target = membership_b.user
    api_client.force_login(manager)
    response = api_client.patch(
        f"/api/users/{target.pk}/", {"is_active": False}, content_type="application/json"
    )
    assert response.status_code == 404
    target.refresh_from_db()
    assert target.is_active is True


@pytest.mark.django_db
def test_manager_can_manage_a_client_user_they_are_assigned_to(
    api_client, manager, membership_a, client_a
):
    StaffAssignment.objects.create(user=manager, client=client_a)
    target = membership_a.user
    api_client.force_login(manager)
    response = api_client.patch(
        f"/api/users/{target.pk}/", {"is_active": False}, content_type="application/json"
    )
    assert response.status_code == 200
    target.refresh_from_db()
    assert target.is_active is False


@pytest.mark.django_db
def test_partner_can_manage_a_client_user_in_any_tenant(api_client, partner, membership_b):
    """Partners see every client, so client scope admits them everywhere."""
    target = membership_b.user
    api_client.force_login(partner)
    response = api_client.patch(
        f"/api/users/{target.pk}/", {"is_active": False}, content_type="application/json"
    )
    assert response.status_code == 200
    target.refresh_from_db()
    assert target.is_active is False


@pytest.mark.django_db
def test_staff_cannot_manage_a_colleague_outside_their_scope_by_role_rank(
    api_client, staff, client_b
):
    """Rank checks still apply to staff accounts; scope only narrows them."""
    colleague = make_mfa_user("colleague@example.com", role=Role.STAFF)
    api_client.force_login(staff)
    response = api_client.patch(
        f"/api/users/{colleague.pk}/", {"is_active": False}, content_type="application/json"
    )
    assert response.status_code == 404


# --- passkey user verification and lockout ----------------------------------------


@pytest.mark.django_db
def test_passkey_options_require_user_verification(api_client, client_user):
    api_client.force_login(client_user)
    register = api_client.post(
        "/api/auth/passkey/register/start/", content_type="application/json"
    )
    assert register.status_code == 200
    assert register.json()["options"]["authenticatorSelection"]["userVerification"] == "required"

    login = api_client.post(
        "/api/auth/passkey/login/start/",
        {"email": client_user.email},
        content_type="application/json",
    )
    assert login.status_code == 200
    assert login.json()["options"]["userVerification"] == "required"


@pytest.mark.django_db
def test_passkey_login_is_refused_for_a_locked_account(api_client, client_user):
    Passkey.objects.create(
        user=client_user,
        credential_id="AQID",
        public_key=b"public-key-bytes",
        sign_count=0,
        label="Laptop",
    )
    User.objects.filter(pk=client_user.pk).update(
        locked_until=timezone.now() + timedelta(minutes=10)
    )
    api_client.post(
        "/api/auth/passkey/login/start/",
        {"email": client_user.email},
        content_type="application/json",
    )

    class Verification:
        new_sign_count = 1

    with patch("accounts.passkeys.verify_authentication", return_value=Verification()):
        finish = api_client.post(
            "/api/auth/passkey/login/finish/",
            {"credential": {"id": "AQID", "rawId": "AQID"}},
            content_type="application/json",
        )
    assert finish.status_code == 423
    assert api_client.session.get("_auth_user_id") is None


# --- step-up re-authentication for factor changes ---------------------------------


@pytest.mark.django_db
def test_mfa_disable_requires_the_current_password(api_client, client_user):
    client_user.totp_secret = "JBSWY3DPEHPK3PXP"
    client_user.totp_confirmed = True
    client_user.mfa_enabled = True
    client_user.save(
        update_fields=["totp_secret_encrypted", "totp_confirmed", "mfa_enabled"]
    )
    api_client.force_login(client_user)

    missing = api_client.post("/api/auth/mfa/disable/", {}, content_type="application/json")
    assert missing.status_code == 400
    assert missing.json()["detail"] == "Enter your current password."

    wrong = api_client.post(
        "/api/auth/mfa/disable/", {"password": "not-the-password"}, content_type="application/json"
    )
    assert wrong.status_code == 400
    client_user.refresh_from_db()
    assert client_user.totp_confirmed is True

    ok = api_client.post(
        "/api/auth/mfa/disable/",
        {"password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert ok.status_code == 200
    client_user.refresh_from_db()
    assert client_user.totp_confirmed is False


@pytest.mark.django_db
def test_recovery_regenerate_requires_the_current_password(api_client, client_user):
    api_client.force_login(client_user)
    refused = api_client.post(
        "/api/auth/mfa/recovery/regenerate/", {}, content_type="application/json"
    )
    assert refused.status_code == 400
    assert refused.json()["detail"] == "Enter your current password."
    assert not RecoveryCode.objects.filter(user=client_user).exists()

    wrong = api_client.post(
        "/api/auth/mfa/recovery/regenerate/",
        {"password": "not-the-password"},
        content_type="application/json",
    )
    assert wrong.status_code == 400

    ok = api_client.post(
        "/api/auth/mfa/recovery/regenerate/",
        {"password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert ok.status_code == 201
    assert len(ok.json()["recovery_codes"]) == 10


@pytest.mark.django_db
def test_passkey_remove_requires_the_current_password(api_client, client_user):
    passkey = Passkey.objects.create(
        user=client_user,
        credential_id="AQID",
        public_key=b"public-key-bytes",
        sign_count=0,
        label="Laptop",
    )
    api_client.force_login(client_user)
    refused = api_client.post(
        f"/api/auth/passkeys/{passkey.pk}/remove/", {}, content_type="application/json"
    )
    assert refused.status_code == 400
    assert refused.json()["detail"] == "Enter your current password."
    assert Passkey.objects.filter(pk=passkey.pk).exists()

    wrong = api_client.post(
        f"/api/auth/passkeys/{passkey.pk}/remove/",
        {"password": "not-the-password"},
        content_type="application/json",
    )
    assert wrong.status_code == 400
    assert Passkey.objects.filter(pk=passkey.pk).exists()

    ok = api_client.post(
        f"/api/auth/passkeys/{passkey.pk}/remove/",
        {"password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert ok.status_code == 200
    assert not Passkey.objects.filter(pk=passkey.pk).exists()


@pytest.mark.django_db
def test_staff_cannot_remove_their_last_second_factor(api_client, staff):
    """A staff account with only a passkey must not be left with no factor."""
    staff.totp_confirmed = False
    staff.totp_secret_encrypted = ""
    staff.mfa_enabled = False
    staff.save(update_fields=["totp_confirmed", "totp_secret_encrypted", "mfa_enabled"])
    only = Passkey.objects.create(
        user=staff,
        credential_id="STAFFONLY",
        public_key=b"public-key-bytes",
        sign_count=0,
        label="Laptop",
    )
    staff.refresh_mfa_enabled()
    api_client.force_login(staff)

    refused = api_client.post(
        f"/api/auth/passkeys/{only.pk}/remove/",
        {"password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert refused.status_code == 400
    assert refused.json()["detail"] == "Staff accounts must keep a second factor."
    assert Passkey.objects.filter(pk=only.pk).exists()


@pytest.mark.django_db
def test_staff_may_remove_a_passkey_while_an_authenticator_remains(api_client, staff):
    extra = Passkey.objects.create(
        user=staff,
        credential_id="STAFFEXTRA",
        public_key=b"public-key-bytes",
        sign_count=0,
        label="Backup",
    )
    api_client.force_login(staff)
    ok = api_client.post(
        f"/api/auth/passkeys/{extra.pk}/remove/",
        {"password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert ok.status_code == 200
    assert not Passkey.objects.filter(pk=extra.pk).exists()


# --- MFA predicate consistency ----------------------------------------------------


@pytest.mark.django_db
def test_has_mfa_ignores_a_stale_mfa_enabled_flag(api_client):
    """A confirmed authenticator is a factor even if the mirror flag is False."""
    user = make_mfa_user("mirror.drift@example.com", role=Role.STAFF)
    User.objects.filter(pk=user.pk).update(mfa_enabled=False)
    user.refresh_from_db()
    assert user.has_mfa is True

    response = api_client.post(
        "/api/auth/login/",
        {"email": user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert response.status_code == 200
    assert response.json()["status"] == "mfa_required"


@pytest.mark.django_db
def test_mfa_enabled_without_a_factor_still_routes_to_enrolment(api_client):
    """The mirror flag alone must not admit a staff account past the gate."""
    user = make_user("no.factor@example.com", role=Role.STAFF)
    User.objects.filter(pk=user.pk).update(mfa_enabled=True)
    user.refresh_from_db()
    assert user.has_mfa is False

    response = api_client.post(
        "/api/auth/login/",
        {"email": user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert response.status_code == 200
    assert response.json()["status"] == "enrolment_required"
    assert api_client.session.get("_auth_user_id") is None


# --- malformed UUID input ---------------------------------------------------------


@pytest.mark.django_db
def test_malformed_uuid_query_param_is_a_400_not_a_500(api_client, partner):
    api_client.force_login(partner)
    response = api_client.get("/api/documents/?client=not-a-uuid")
    assert response.status_code == 400
    assert response.json() == {"status": "error", "detail": "Invalid request."}
