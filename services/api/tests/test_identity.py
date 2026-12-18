"""2a: identity, RBAC, invite-only onboarding, lockout, sessions, MFA, passkeys."""

from datetime import timedelta
from unittest.mock import patch

import pyotp
import pytest
from django.contrib.auth.hashers import check_password
from django.test import Client
from django.utils import timezone

from accounts.models import AccountToken, Passkey, RecoveryCode, Role, User
from accounts.services import (
    generate_recovery_codes,
    issue_token,
    verify_recovery_code,
    verify_totp,
)
from audit.models import AuditAction, AuditLog
from tests.conftest import make_mfa_user, make_user

# --- password hashing and policy --------------------------------------------------


@pytest.mark.django_db
def test_passwords_are_argon2id_and_minimum_twelve():
    user = make_user("alice@example.com", password="a-long-enough-password")
    assert user.password.startswith("argon2")
    assert check_password("a-long-enough-password", user.password)
    from django.conf import settings

    minimum = next(
        item for item in settings.AUTH_PASSWORD_VALIDATORS if item["NAME"].endswith("MinimumLengthValidator")
    )
    assert minimum["OPTIONS"]["min_length"] == 12


@pytest.mark.django_db
def test_no_public_signup_route_exists():
    paths = {url.pattern.regex.pattern for url in __import__("config.urls", fromlist=["urlpatterns"]).urlpatterns}
    joined = " ".join(paths)
    assert "signup" not in joined and "register" not in joined


# --- invitation ------------------------------------------------------------------


@pytest.mark.django_db
def test_partner_can_invite_a_partner(api_client, partner):
    """PARTNER was absent from the serializer's choices, so the view's
    "only a partner can invite a partner" check could never be reached."""
    api_client.force_login(partner)
    response = api_client.post(
        "/api/users/invite/",
        {"email": "newpartner@example.com", "name": "New Partner", "role": "partner"},
        content_type="application/json",
    )
    assert response.status_code == 201
    assert User.objects.get(email="newpartner@example.com").role == Role.PARTNER


@pytest.mark.django_db
def test_non_partner_cannot_invite_a_partner(api_client, staff):
    api_client.force_login(staff)
    response = api_client.post(
        "/api/users/invite/",
        {"email": "wannabe@example.com", "name": "Not A Partner", "role": "partner"},
        content_type="application/json",
    )
    assert response.status_code == 403
    assert not User.objects.filter(email="wannabe@example.com").exists()


@pytest.mark.django_db
def test_staff_can_invite_and_token_is_single_use(api_client, staff):
    api_client.force_login(staff)
    response = api_client.post(
        "/api/users/invite/",
        {"email": "newclient@example.com", "name": "New Client", "role": "client"},
        content_type="application/json",
    )
    assert response.status_code == 201
    user = User.objects.get(email="newclient@example.com")
    assert user.has_usable_password() is False
    token = AccountToken.objects.get(user=user, kind=AccountToken.Kind.INVITE)
    assert token.token_hash  # only a hash is stored
    assert AuditLog.objects.filter(action=AuditAction.USER_INVITED).exists()


@pytest.mark.django_db
def test_accept_invite_requires_token_and_sets_password(api_client, staff):
    api_client.force_login(staff)
    api_client.post(
        "/api/users/invite/",
        {"email": "newclient@example.com", "name": "New Client", "role": "client"},
        content_type="application/json",
    )
    user = User.objects.get(email="newclient@example.com")
    # The raw token is only available from the mail; recreate one to simulate the link.
    from accounts.services import issue_token as real_issue

    AccountToken.objects.all().delete()
    raw = real_issue(user, AccountToken.Kind.INVITE)

    bad = api_client.post(
        "/api/auth/invite/accept/",
        {"token": "not-a-token", "password": "a-long-enough-password"},
        content_type="application/json",
    )
    assert bad.status_code == 400

    ok = api_client.post(
        "/api/auth/invite/accept/",
        {"token": raw, "password": "a-long-enough-password"},
        content_type="application/json",
    )
    assert ok.status_code == 200
    user.refresh_from_db()
    assert user.check_password("a-long-enough-password")
    assert user.is_email_verified

    replay = api_client.post(
        "/api/auth/invite/accept/",
        {"token": raw, "password": "another-long-password"},
        content_type="application/json",
    )
    assert replay.status_code == 400


@pytest.mark.django_db
def test_client_role_cannot_invite(api_client, client_user):
    api_client.force_login(client_user)
    response = api_client.post(
        "/api/users/invite/",
        {"email": "x@example.com", "name": "X", "role": "client"},
        content_type="application/json",
    )
    assert response.status_code == 403


# --- lockout ---------------------------------------------------------------------


@pytest.mark.django_db
def test_five_failures_lock_for_fifteen_minutes_and_audit_both_events(api_client, client_user):
    for _ in range(5):
        response = api_client.post(
            "/api/auth/login/",
            {"email": client_user.email, "password": "wrong-password"},
            content_type="application/json",
        )
        assert response.status_code == 400
    client_user.refresh_from_db()
    assert client_user.locked_until is not None
    assert AuditLog.objects.filter(action=AuditAction.LOGIN_LOCKED).exists()

    locked = api_client.post(
        "/api/auth/login/",
        {"email": client_user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert locked.status_code == 423

    # Expire the lock, then succeed; the success path records the unlock.
    User.objects.filter(pk=client_user.pk).update(locked_until=timezone.now() - timedelta(seconds=1))
    ok = api_client.post(
        "/api/auth/login/",
        {"email": client_user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert ok.status_code == 200
    assert AuditLog.objects.filter(action=AuditAction.LOGIN_UNLOCKED).exists()


@pytest.mark.django_db
def test_login_rotates_the_session_and_logout_invalidates(api_client, client_user):
    api_client.get("/api/auth/csrf/")
    pre_login_session = api_client.session.session_key
    response = api_client.post(
        "/api/auth/login/",
        {"email": client_user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert response.status_code == 200
    post_login_session = api_client.session.session_key
    assert pre_login_session != post_login_session
    assert AuditLog.objects.filter(action=AuditAction.SESSION_ROTATED).exists()

    out = api_client.post("/api/auth/logout/", content_type="application/json")
    assert out.status_code == 200
    assert api_client.session.get("_auth_user_id") is None


@pytest.mark.django_db
def test_session_expires_after_thirty_minutes_idle(settings):
    assert settings.SESSION_COOKIE_AGE == 30 * 60
    assert settings.SESSION_SAVE_EVERY_REQUEST is True


@pytest.mark.django_db
def test_csrf_is_enforced_on_unsafe_methods(client_user):
    api_client = Client(enforce_csrf_checks=True)
    api_client.force_login(client_user)
    blocked = api_client.post("/api/auth/logout/", content_type="application/json")
    assert blocked.status_code == 403

    token_response = Client().get("/api/auth/csrf/")
    token = token_response.json()["csrfToken"]
    from django.conf import settings

    api_client.cookies[settings.CSRF_COOKIE_NAME] = token
    ok = api_client.post(
        "/api/auth/logout/", content_type="application/json", HTTP_X_CSRFTOKEN=token
    )
    assert ok.status_code == 200


# --- MFA -------------------------------------------------------------------------


@pytest.mark.django_db
def test_staff_cannot_use_portal_with_password_alone(api_client, staff):
    """No factor means no portal usage, but the account is steered to enrolment.

    This used to answer 403 and leave the account with no way to enrol at all.
    The response is now 200 with ``enrolment_required``, and the session it
    creates cannot reach portal data.
    """
    staff.totp_confirmed = False
    staff.totp_secret_encrypted = ""
    staff.mfa_enabled = False
    staff.save(update_fields=["totp_confirmed", "totp_secret_encrypted", "mfa_enabled"])
    response = api_client.post(
        "/api/auth/login/",
        {"email": staff.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert response.status_code == 200
    assert response.json()["status"] == "enrolment_required"
    # No usable portal session exists, and portal data stays unreachable.
    assert api_client.session.get("_auth_user_id") is None
    assert api_client.get("/api/me/").status_code in (401, 403)


@pytest.mark.django_db
def test_staff_password_then_totp(api_client, staff):
    first = api_client.post(
        "/api/auth/login/",
        {"email": staff.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert first.status_code == 200
    assert first.json()["status"] == "mfa_required"

    code = pyotp.TOTP(staff.totp_secret).now()
    second = api_client.post(
        "/api/auth/mfa/totp/verify/", {"code": code}, content_type="application/json"
    )
    assert second.status_code == 200
    assert AuditLog.objects.filter(action=AuditAction.MFA_VERIFIED).exists()


@pytest.mark.django_db
def test_totp_replay_is_rejected(staff):
    code = pyotp.TOTP(staff.totp_secret).now()
    assert verify_totp(staff, code) is True
    assert verify_totp(staff, code) is False


@pytest.mark.django_db
def test_recovery_codes_are_one_time(client_user):
    codes = generate_recovery_codes(client_user, count=3)
    assert len(codes) == 3
    assert verify_recovery_code(client_user, codes[0]) is True
    assert verify_recovery_code(client_user, codes[0]) is False
    assert RecoveryCode.objects.filter(user=client_user, used_at__isnull=False).count() == 1


@pytest.mark.django_db
def test_recovery_code_hashing_is_fast_and_unsalted(client_user):
    """Ten codes must not cost ten Argon2 rounds.

    On a small instance each Argon2 hash took ~2s, so enrolling took longer than
    the portal's proxy timeout and reported failure for a successful enrolment.
    """
    import time

    started = time.monotonic()
    codes = generate_recovery_codes(client_user, count=10)
    elapsed = time.monotonic() - started
    assert elapsed < 2.0, f"generating 10 codes took {elapsed:.1f}s"

    stored = list(RecoveryCode.objects.filter(user=client_user).values_list("code_hash", flat=True))
    assert all(entry.startswith("sha256$") for entry in stored)
    # Groups of four, ending in the 8-character tail: easy to read from paper.
    assert all(len(code) == 23 and code.count("-") == 3 for code in codes)
    assert verify_recovery_code(client_user, codes[0].lower()) is True


@pytest.mark.django_db
def test_recovery_code_accepts_the_code_without_punctuation(client_user):
    code = generate_recovery_codes(client_user, count=1)[0]
    flattened = code.replace("-", "").lower()
    assert verify_recovery_code(client_user, flattened) is True


@pytest.mark.django_db
def test_staff_totp_secret_is_encrypted_at_rest(staff):
    staff.refresh_from_db()
    assert staff.totp_secret_encrypted != "JBSWY3DPEHPK3PXP"
    assert staff.totp_secret == "JBSWY3DPEHPK3PXP"


# --- passkeys --------------------------------------------------------------------


@pytest.mark.django_db
def test_passkey_register_start_returns_options(api_client, client_user):
    api_client.force_login(client_user)
    response = api_client.post("/api/auth/passkey/register/start/", content_type="application/json")
    assert response.status_code == 200
    options = response.json()["options"]
    assert options["rp"]["id"] == "localhost"
    assert "challenge" in options


@pytest.mark.django_db
def test_passkey_register_finish_and_remove(api_client, client_user):
    api_client.force_login(client_user)
    api_client.post("/api/auth/passkey/register/start/", content_type="application/json")

    class Verification:
        credential_id = b"\x01\x02\x03"
        credential_public_key = b"public-key-bytes"
        sign_count = 0
        aaguid = "00000000-0000-0000-0000-000000000000"

    with patch(
        "accounts.passkeys.verification_from_registration", return_value=Verification()
    ):
        response = api_client.post(
            "/api/auth/passkey/register/finish/",
            {"credential": {"id": "AQID"}, "label": "Laptop"},
            content_type="application/json",
        )
    assert response.status_code == 201
    passkey = Passkey.objects.get(user=client_user)
    assert passkey.label == "Laptop"
    assert AuditLog.objects.filter(action=AuditAction.PASSKEY_ADDED).exists()

    removed = api_client.post(
        f"/api/auth/passkeys/{passkey.pk}/remove/",
        {"password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert removed.status_code == 200
    assert not Passkey.objects.filter(pk=passkey.pk).exists()
    assert AuditLog.objects.filter(action=AuditAction.PASSKEY_REMOVED).exists()


@pytest.mark.django_db
def test_passkey_login_finish_creates_a_session(api_client, client_user):
    passkey = Passkey.objects.create(
        user=client_user,
        credential_id="AQID",
        public_key=b"public-key-bytes",
        sign_count=0,
        label="Laptop",
    )
    start = api_client.post(
        "/api/auth/passkey/login/start/",
        {"email": client_user.email},
        content_type="application/json",
    )
    assert start.status_code == 200

    class Verification:
        new_sign_count = 1

    with patch("accounts.passkeys.verify_authentication", return_value=Verification()):
        finish = api_client.post(
            "/api/auth/passkey/login/finish/",
            {"credential": {"id": "AQID", "rawId": "AQID"}},
            content_type="application/json",
        )
    assert finish.status_code == 200
    assert api_client.session.get("_auth_user_id") == str(client_user.pk)
    passkey.refresh_from_db()
    assert passkey.sign_count == 1


@pytest.mark.django_db
def test_passkey_login_for_an_unknown_credential_is_refused(api_client):
    api_client.post("/api/auth/passkey/login/start/", {}, content_type="application/json")
    response = api_client.post(
        "/api/auth/passkey/login/finish/",
        {"credential": {"id": "doesnotexist", "rawId": "doesnotexist"}},
        content_type="application/json",
    )
    assert response.status_code == 400


# --- password reset --------------------------------------------------------------


@pytest.mark.django_db
def test_password_reset_does_not_reveal_whether_an_address_exists(api_client, client_user):
    known = api_client.post(
        "/api/auth/password/reset/", {"email": client_user.email}, content_type="application/json"
    )
    unknown = api_client.post(
        "/api/auth/password/reset/", {"email": "nobody@example.com"}, content_type="application/json"
    )
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json()
    assert AccountToken.objects.filter(user=client_user, kind=AccountToken.Kind.RESET).exists()


@pytest.mark.django_db
def test_password_reset_confirm_is_single_use(api_client, client_user):
    raw = issue_token(client_user, AccountToken.Kind.RESET)
    ok = api_client.post(
        "/api/auth/password/reset/confirm/",
        {"token": raw, "password": "a-brand-new-password"},
        content_type="application/json",
    )
    assert ok.status_code == 200
    client_user.refresh_from_db()
    assert client_user.check_password("a-brand-new-password")
    replay = api_client.post(
        "/api/auth/password/reset/confirm/",
        {"token": raw, "password": "another-brand-new-password"},
        content_type="application/json",
    )
    assert replay.status_code == 400


@pytest.mark.django_db
def test_expired_tokens_are_refused(api_client, client_user):
    raw = issue_token(client_user, AccountToken.Kind.RESET)
    AccountToken.objects.filter(user=client_user, kind=AccountToken.Kind.RESET).update(
        expires_at=timezone.now() - timedelta(minutes=1)
    )
    response = api_client.post(
        "/api/auth/password/reset/confirm/",
        {"token": raw, "password": "a-brand-new-password"},
        content_type="application/json",
    )
    assert response.status_code == 400


# --- user management -------------------------------------------------------------


@pytest.mark.django_db
def test_permission_change_is_audited(api_client, partner, staff):
    api_client.force_login(partner)
    response = api_client.patch(
        f"/api/users/{staff.pk}/",
        {"role": "manager"},
        content_type="application/json",
    )
    assert response.status_code == 200
    entry = AuditLog.objects.get(action=AuditAction.USER_PERMISSIONS_CHANGED)
    assert entry.actor == partner
    assert "role" in entry.metadata["fields"]


@pytest.mark.django_db
def test_partner_can_unlock_and_it_is_audited(api_client, partner, client_user):
    User.objects.filter(pk=client_user.pk).update(
        locked_until=timezone.now() + timedelta(minutes=10)
    )
    api_client.force_login(partner)
    response = api_client.post(f"/api/users/{client_user.pk}/unlock/", content_type="application/json")
    assert response.status_code == 200
    client_user.refresh_from_db()
    assert client_user.locked_until is None
    assert AuditLog.objects.filter(action=AuditAction.LOGIN_UNLOCKED).exists()


@pytest.mark.django_db
def test_invite_token_is_hashed_not_stored_plaintext(staff):
    raw = issue_token(make_user("invitee@example.com"), AccountToken.Kind.INVITE, created_by=staff)
    token = AccountToken.objects.get(kind=AccountToken.Kind.INVITE)
    assert raw not in token.token_hash
    assert len(token.token_hash) == 64


@pytest.mark.django_db
def test_csrf_endpoint_sets_a_readable_token_cookie(api_client):
    response = api_client.get("/api/auth/csrf/")
    assert response.status_code == 200
    token = response.json()["csrfToken"]
    assert token
    # The JS-readable cookie carries the same token so the browser can send it.
    assert response.cookies["portal_csrf"].value == token
    # It must be readable by the browser so the client can echo it back.
    assert not response.cookies["portal_csrf"].get("httponly", False)


@pytest.mark.django_db
def test_display_name_email_and_verification_status_come_from_login_and_session(api_client, client_user):
    """The session payload carries the user fields every page header needs."""
    response = api_client.post(
        "/api/auth/login/",
        {"email": client_user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    payload = response.json()["user"]
    assert payload["email"] == client_user.email
    assert payload["name"] == client_user.name
    assert payload["is_email_verified"] is True
    assert "unread_messages" in payload


@pytest.mark.django_db
def test_session_payload_carries_the_unread_message_count(
    api_client, client_user, staff, staff_assigned, client_a, membership_a
):
    """The shell badge reads this field, so every portal page render needs one
    API call rather than two (session + full thread list)."""
    from messaging.models import Message, Thread

    thread = Thread.objects.create(client=client_a, subject="Badge")
    thread.participants.add(client_user, staff)
    Message.objects.create(thread=thread, sender=staff, body="One")
    Message.objects.create(thread=thread, sender=staff, body="Two")
    Message.objects.create(thread=thread, sender=client_user, body="Mine")

    api_client.force_login(client_user)
    assert api_client.get("/api/auth/session/").json()["user"]["unread_messages"] == 2
    api_client.get(f"/api/threads/{thread.pk}/")
    assert api_client.get("/api/auth/session/").json()["user"]["unread_messages"] == 0


@pytest.mark.django_db
def test_login_issues_a_readable_csrf_token_that_stays_valid_for_logout(client_user):
    """Sign-in rotates the CSRF secret. The JS-readable portal_csrf cookie must
    carry the rotated token, or the client echoes the stale one and the next
    unsafe request (sign-out) fails with 403."""
    from django.conf import settings
    from django.middleware.csrf import _get_new_csrf_string
    from django.test import Client

    browser = Client(enforce_csrf_checks=True)
    stale = _get_new_csrf_string()
    browser.cookies[settings.CSRF_COOKIE_NAME] = stale
    browser.cookies["portal_csrf"] = "0" * 32

    login_response = browser.post(
        "/api/auth/login/",
        {"email": client_user.email, "password": "correct-horse-battery"},
        content_type="application/json",
        HTTP_X_CSRFTOKEN="0" * 32,
    )
    assert login_response.status_code == 200
    rotated = login_response.cookies["portal_csrf"].value
    assert rotated
    assert rotated != "0" * 32
    assert not login_response.cookies["portal_csrf"].get("httponly", False)

    # Echoing the rotated token lets the client sign itself out.
    out = browser.post(
        "/api/auth/logout/",
        content_type="application/json",
        HTTP_X_CSRFTOKEN=rotated,
    )
    assert out.status_code == 200


# --- email verification gate ------------------------------------------------------


@pytest.mark.django_db
def test_unverified_client_can_sign_in_but_cannot_use_the_portal(api_client, client_a, membership_a):
    """The gate used to be described in can_use_portal and enforced nowhere.

    A client that never accepted an invitation holds a valid session; every
    portal endpoint must still refuse it, and /auth/session/ must say why.
    ``/auth/me/`` reports the signed-in identity and its portal eligibility, so
    it stays reachable — that is how the UI knows which remedy to offer.
    """
    from clients.models import ClientMembership

    user = User.objects.create_user(
        "unverified@example.com", "Unverified", password="correct-horse-battery", role=Role.CLIENT
    )
    ClientMembership.objects.create(user=user, client=client_a)

    sign_in = api_client.post(
        "/api/auth/login/",
        {"email": user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert sign_in.status_code == 200
    assert sign_in.json()["status"] == "email_unverified"
    assert api_client.session.get("_auth_user_id") == str(user.pk)

    session = api_client.get("/api/auth/session/")
    assert session.json()["status"] == "email_unverified"
    assert session.json()["user"]["is_email_verified"] is False

    assert api_client.get("/api/me/").json()["can_use_portal"] is False

    for path in ("/api/clients/", "/api/documents/", "/api/threads/", "/api/dashboard/"):
        response = api_client.get(path)
        assert response.status_code == 403, f"{path} let an unverified client through"


@pytest.mark.django_db
def test_verifying_the_address_opens_the_portal(api_client, client_a, membership_a):
    user = User.objects.create_user(
        "verify@example.com", "Verify", password="correct-horse-battery", role=Role.CLIENT
    )
    from clients.models import ClientMembership

    ClientMembership.objects.create(user=user, client=client_a)
    api_client.force_login(user)
    assert api_client.get("/api/clients/").status_code == 403

    raw = issue_token(user, AccountToken.Kind.VERIFY)
    api_client.post("/api/auth/verify-email/", {"token": raw}, content_type="application/json")

    user.refresh_from_db()
    assert user.is_email_verified
    assert api_client.get("/api/clients/").status_code == 200
    assert AuditLog.objects.filter(action=AuditAction.EMAIL_VERIFIED).exists()


@pytest.mark.django_db
def test_verification_link_is_single_use(api_client, client_user):
    raw = issue_token(client_user, AccountToken.Kind.VERIFY)
    first = api_client.post(
        "/api/auth/verify-email/", {"token": raw}, content_type="application/json"
    )
    replay = api_client.post(
        "/api/auth/verify-email/", {"token": raw}, content_type="application/json"
    )
    assert first.status_code == 200
    assert replay.status_code == 400


@pytest.mark.django_db
def test_resend_verification_requires_a_session_and_issues_a_token(api_client, client_user):
    anonymous = api_client.post("/api/auth/verify-email/resend/", content_type="application/json")
    assert anonymous.status_code in {401, 403}

    client_user.email_verified_at = None
    client_user.save(update_fields=["email_verified_at"])
    api_client.force_login(client_user)
    response = api_client.post("/api/auth/verify-email/resend/", content_type="application/json")
    assert response.status_code == 200
    assert AccountToken.objects.filter(
        user=client_user,
        kind=AccountToken.Kind.VERIFY,
        used_at__isnull=True,
    ).exists()


@pytest.mark.django_db
def test_resend_verification_is_a_no_op_when_already_verified(api_client, client_user):
    api_client.force_login(client_user)
    response = api_client.post("/api/auth/verify-email/resend/", content_type="application/json")
    assert response.status_code == 200
    assert not AccountToken.objects.filter(
        user=client_user, kind=AccountToken.Kind.VERIFY
    ).exists()


# --- password change --------------------------------------------------------------


@pytest.mark.django_db
def test_password_change_requires_the_current_password(api_client, client_user):
    api_client.force_login(client_user)
    wrong = api_client.post(
        "/api/auth/password/change/",
        {"current_password": "not-the-password", "new_password": "a-brand-new-password"},
        content_type="application/json",
    )
    assert wrong.status_code == 400
    client_user.refresh_from_db()
    assert client_user.check_password("correct-horse-battery")


@pytest.mark.django_db
def test_password_change_sets_the_new_password_and_audits(api_client, client_user):
    api_client.force_login(client_user)
    response = api_client.post(
        "/api/auth/password/change/",
        {"current_password": "correct-horse-battery", "new_password": "a-brand-new-password"},
        content_type="application/json",
    )
    assert response.status_code == 200
    client_user.refresh_from_db()
    assert client_user.check_password("a-brand-new-password")
    assert AuditLog.objects.filter(action=AuditAction.PASSWORD_CHANGED).exists()


@pytest.mark.django_db
def test_password_change_applies_the_length_policy(api_client, client_user):
    api_client.force_login(client_user)
    response = api_client.post(
        "/api/auth/password/change/",
        {"current_password": "correct-horse-battery", "new_password": "short"},
        content_type="application/json",
    )
    assert response.status_code == 400
    assert "new_password" in response.json()["errors"]


@pytest.mark.django_db
def test_password_change_clears_a_lockout(api_client, client_user):
    User.objects.filter(pk=client_user.pk).update(
        failed_attempts=4, locked_until=timezone.now() + timedelta(minutes=10)
    )
    api_client.force_login(client_user)
    response = api_client.post(
        "/api/auth/password/change/",
        {"current_password": "correct-horse-battery", "new_password": "a-brand-new-password"},
        content_type="application/json",
    )
    assert response.status_code == 200
    client_user.refresh_from_db()
    assert client_user.locked_until is None
    assert client_user.failed_attempts == 0


# --- last-partner guard ------------------------------------------------------------


@pytest.mark.django_db
def test_an_account_cannot_administer_itself(api_client, partner):
    """Self-administration goes through the Security screen, not the team list.

    The endpoint refuses every self-change, so no role, however senior, can
    promote itself in one request.
    """
    api_client.force_login(partner)
    for change in ({"is_active": False}, {"role": "manager"}, {"name": "Renamed"}):
        response = api_client.patch(
            f"/api/users/{partner.pk}/", change, content_type="application/json"
        )
        assert response.status_code == 403, change
    partner.refresh_from_db()
    assert partner.is_active and partner.role == Role.PARTNER


@pytest.mark.django_db
def test_the_last_active_partner_cannot_be_removed(api_client, partner):
    """A partner cannot leave the practice without another administrator.

    The endpoint refuses self-administration before any role logic runs, so a
    partner cannot demote or deactivate itself. The last-partner guard in
    UserDetailView is a second backstop: it is unreachable through this route
    because only an active partner can manage a partner, and that actor counts
    as the remaining active partner. These assertions pin the effective rule:
    partner B may remove partner A, but then B cannot remove itself and A's
    deactivated account cannot authenticate.
    """
    second = make_mfa_user("second.partner@example.com", role=Role.PARTNER)
    api_client.force_login(second)
    assert api_client.patch(
        f"/api/users/{partner.pk}/", {"is_active": False}, content_type="application/json"
    ).status_code == 200
    partner.refresh_from_db()
    assert partner.is_active is False

    second.refresh_from_db()
    assert second.is_active is True and second.role == Role.PARTNER
    # Now `second` is the only active partner. It cannot demote itself.
    self_demote = api_client.patch(
        f"/api/users/{second.pk}/", {"role": "manager"}, content_type="application/json"
    )
    assert self_demote.status_code == 403
    second.refresh_from_db()
    assert second.role == Role.PARTNER

    # The deactivated partner cannot authenticate and so cannot act either.
    api_client.force_login(partner)
    assert api_client.patch(
        f"/api/users/{second.pk}/", {"is_active": False}, content_type="application/json"
    ).status_code in {401, 403}
    second.refresh_from_db()
    assert second.is_active is True


@pytest.mark.django_db
def test_a_partner_may_remove_another_partner(api_client, partner):
    """The guard protects the last one, not partners in general."""
    second = make_user("second.partner@example.com", role=Role.PARTNER)
    api_client.force_login(partner)
    response = api_client.patch(
        f"/api/users/{second.pk}/", {"is_active": False}, content_type="application/json"
    )
    assert response.status_code == 200
    second.refresh_from_db()
    assert second.is_active is False


# --- role administration hierarchy --------------------------------------------------


@pytest.mark.django_db
def test_a_staff_member_cannot_promote_another_user_to_partner(api_client, staff):
    """The team list is open to every staff member. Without a rank check a staff
    account could PATCH any colleague to partner in one request."""
    target = make_user("colleague@example.com", role=Role.STAFF)
    api_client.force_login(staff)
    response = api_client.patch(
        f"/api/users/{target.pk}/", {"role": "partner"}, content_type="application/json"
    )
    assert response.status_code == 404  # not disclosed to a peer
    target.refresh_from_db()
    assert target.role == Role.STAFF


@pytest.mark.django_db
def test_a_staff_member_cannot_deactivate_a_manager(api_client, staff, manager):
    api_client.force_login(staff)
    response = api_client.patch(
        f"/api/users/{manager.pk}/", {"is_active": False}, content_type="application/json"
    )
    assert response.status_code == 404
    manager.refresh_from_db()
    assert manager.is_active is True


@pytest.mark.django_db
def test_a_manager_may_manage_staff_but_not_partners(api_client, manager, staff, partner):
    api_client.force_login(manager)
    assert api_client.patch(
        f"/api/users/{staff.pk}/", {"is_active": False}, content_type="application/json"
    ).status_code == 200
    assert api_client.patch(
        f"/api/users/{partner.pk}/", {"is_active": False}, content_type="application/json"
    ).status_code == 404


@pytest.mark.django_db
def test_a_staff_member_cannot_invite_a_manager(api_client, staff):
    """Inviting above your rank is the same escalation by another route: invite
    a manager to an address you control, accept it, and sign in as a manager."""
    api_client.force_login(staff)
    response = api_client.post(
        "/api/users/invite/",
        {"email": "sneaky.manager@example.com", "name": "Sneaky", "role": "manager"},
        content_type="application/json",
    )
    assert response.status_code == 403
    assert not User.objects.filter(email="sneaky.manager@example.com").exists()


@pytest.mark.django_db
def test_a_manager_may_invite_staff_and_clients_but_not_partners(api_client, manager):
    api_client.force_login(manager)
    assert api_client.post(
        "/api/users/invite/",
        {"email": "new.staff@example.com", "name": "S", "role": "staff"},
        content_type="application/json",
    ).status_code == 201
    assert api_client.post(
        "/api/users/invite/",
        {"email": "new.partner@example.com", "name": "P", "role": "partner"},
        content_type="application/json",
    ).status_code == 403


@pytest.mark.django_db
def test_deactivating_a_user_is_audited(api_client, partner):
    target = make_user("leaver@example.com", role=Role.STAFF)
    api_client.force_login(partner)
    response = api_client.patch(
        f"/api/users/{target.pk}/",
        {"is_active": False},
        content_type="application/json",
    )
    assert response.status_code == 200
    assert AuditLog.objects.filter(
        action=AuditAction.USER_DEACTIVATED, object_id=target.pk
    ).exists()
