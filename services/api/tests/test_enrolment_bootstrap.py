"""First-run enrolment for a staff account that has no second factor.

An invited staff account used to be locked out permanently: login refused a
session until a factor existed, and every enrolment endpoint required a session.
These tests pin the bootstrap session that closes that loop, and the limits on
what it can reach.
"""

import pyotp
import pytest

from accounts.auth import BOOTSTRAP_SESSION_KEY, CHALLENGE_SESSION_KEY
from accounts.models import RecoveryCode, Role, User
from audit.models import AuditAction, AuditLog


def _invited_staff(email: str = "new.staff@example.com") -> User:
    """The shape InviteView leaves behind: a password, no factor."""
    return User.objects.create_user(
        email, "New Staff", password="correct-horse-battery", role=Role.STAFF, is_staff=True
    )


@pytest.mark.django_db
def test_login_without_a_factor_returns_enrolment_required(api_client):
    user = _invited_staff()
    response = api_client.post(
        "/api/auth/login/",
        {"email": user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert response.status_code == 200
    assert response.json()["status"] == "enrolment_required"
    # No usable portal session is created.
    assert api_client.session.get("_auth_user_id") is None
    assert api_client.session.get(BOOTSTRAP_SESSION_KEY) == str(user.pk)


@pytest.mark.django_db
def test_bootstrap_session_can_enrol_and_gains_a_real_session(api_client):
    user = _invited_staff()
    api_client.post(
        "/api/auth/login/",
        {"email": user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )

    started = api_client.post("/api/auth/mfa/totp/enrol/", content_type="application/json")
    assert started.status_code == 200
    secret = started.json()["secret"]

    confirmed = api_client.post(
        "/api/auth/mfa/totp/enrol/confirm/",
        {"code": pyotp.TOTP(secret).now()},
        content_type="application/json",
    )
    assert confirmed.status_code == 201
    assert len(confirmed.json()["recovery_codes"]) == 10

    user.refresh_from_db()
    assert user.totp_confirmed is True
    assert user.mfa_enabled is True
    # The bootstrap marker is gone and a real session now exists.
    assert api_client.session.get(BOOTSTRAP_SESSION_KEY) is None
    assert api_client.session.get("_auth_user_id") == str(user.pk)
    assert AuditLog.objects.filter(action=AuditAction.MFA_ENROLLED).exists()
    assert RecoveryCode.objects.filter(user=user).count() == 10


@pytest.mark.django_db
def test_bootstrap_session_cannot_reach_the_portal(api_client):
    """It authorises the enrolment views only, never ordinary portal data."""
    user = _invited_staff()
    api_client.post(
        "/api/auth/login/",
        {"email": user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )

    for path in ("/api/me/", "/api/users/", "/api/dashboard/", "/api/clients/"):
        response = api_client.get(path)
        assert response.status_code in (401, 403), f"{path} was reachable: {response.status_code}"


@pytest.mark.django_db
def test_session_endpoint_reports_enrolment_required(api_client):
    user = _invited_staff()
    api_client.post(
        "/api/auth/login/",
        {"email": user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    response = api_client.get("/api/auth/session/")
    assert response.json()["status"] == "enrolment_required"


@pytest.mark.django_db
def test_session_endpoint_reports_ok_once_signed_in(api_client, client_user):
    """Guards against dropping session authentication from SessionView.

    Without it every signed-in caller reads as anonymous and the portal bounces
    them back to sign-in, even though the session cookie is valid.
    """
    api_client.force_login(client_user)
    response = api_client.get("/api/auth/session/")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["user"]["email"] == client_user.email


@pytest.mark.django_db
def test_enrolment_endpoints_reject_a_session_with_no_bootstrap_marker(api_client):
    """A bare anonymous request must not be able to enrol anyone."""
    response = api_client.post("/api/auth/mfa/totp/enrol/", content_type="application/json")
    assert response.status_code in (401, 403)


@pytest.mark.django_db
def test_bootstrap_session_is_cleared_when_the_user_is_deactivated(api_client):
    user = _invited_staff()
    api_client.post(
        "/api/auth/login/",
        {"email": user.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    User.objects.filter(pk=user.pk).update(is_active=False)
    response = api_client.post("/api/auth/mfa/totp/enrol/", content_type="application/json")
    assert response.status_code in (401, 403)


@pytest.mark.django_db
def test_staff_with_a_factor_still_gets_the_normal_challenge(api_client, staff):
    """The bootstrap path must not weaken the existing second-factor step."""
    response = api_client.post(
        "/api/auth/login/",
        {"email": staff.email, "password": "correct-horse-battery"},
        content_type="application/json",
    )
    assert response.json()["status"] == "mfa_required"
    assert api_client.session.get(BOOTSTRAP_SESSION_KEY) is None
    assert api_client.session.get(CHALLENGE_SESSION_KEY) == str(staff.pk)
