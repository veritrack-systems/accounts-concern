"""The whole onboarding journey, end to end, as an operator would run it.

Each step is tested on its own elsewhere. This file pins the chain, because the
steps only work if they compose: an invited staff member has no password, a
password-only staff session reaches enrolment and nothing else, and a staff
member with no assignment sees no clients even after signing in successfully.
A regression in any link silently strands a real new colleague at an empty
portal.

Each person gets their own client, as they would have their own browser. Reusing
one client and switching identity with ``force_login`` does not work: the test
client keeps the session that the API login established, so the later request
is anonymous.
"""

import pyotp
import pytest
from django.test import Client

from accounts.models import AccountToken, Role, User
from accounts.services import issue_token
from audit.models import AuditAction, AuditLog
from clients.models import ClientCompany, ClientMembership, StaffAssignment
from clients.tenancy import clients_for_user


def _browser() -> Client:
    return Client()


@pytest.mark.django_db
def test_a_new_staff_member_is_onboarded_end_to_end(partner, client_a):
    """Invite, accept, enrol, sign in, then be given a client to work on."""
    operator = _browser()
    operator.force_login(partner)

    # 1. A partner invites a staff member.
    invited = operator.post(
        "/api/users/invite/",
        {"email": "new.staff@example.com", "name": "New Staff", "role": "staff"},
        content_type="application/json",
    )
    assert invited.status_code == 201
    person = User.objects.get(email="new.staff@example.com")
    assert person.has_usable_password() is False
    assert person.role == Role.STAFF and person.is_staff is True

    # 2. They set a password with the single-use link.
    raw = issue_token(person, AccountToken.Kind.INVITE)
    accepted = _browser().post(
        "/api/auth/invite/accept/",
        {"token": raw, "password": "a-long-enough-password"},
        content_type="application/json",
    )
    assert accepted.status_code == 200
    person.refresh_from_db()
    assert person.check_password("a-long-enough-password")
    assert person.is_email_verified

    # 3. Their first sign-in is refused a session: no second factor yet.
    browser = _browser()
    first = browser.post(
        "/api/auth/login/",
        {"email": person.email, "password": "a-long-enough-password"},
        content_type="application/json",
    )
    assert first.json()["status"] == "enrolment_required"
    assert browser.session.get("_auth_user_id") is None

    # 4. The bootstrap session enrols an authenticator and becomes a real one.
    started = browser.post("/api/auth/mfa/totp/enrol/", content_type="application/json")
    secret = started.json()["secret"]
    confirmed = browser.post(
        "/api/auth/mfa/totp/enrol/confirm/",
        {"code": pyotp.TOTP(secret).now()},
        content_type="application/json",
    )
    assert confirmed.status_code == 201
    assert len(confirmed.json()["recovery_codes"]) == 10
    assert browser.session.get("_auth_user_id") == str(person.pk)

    # 5. Enrolled, but assigned to nothing: the portal is empty, not broken.
    assert clients_for_user(person).count() == 0
    assert browser.get("/api/clients/").json()["clients"] == []

    # 6. A partner assigns the client. Until this happened, step 5 was the
    #    permanent state for every new colleague. The actor must already see the
    #    client: a manager with no assignment of their own cannot assign anyone,
    #    which is deny-by-default working, but it means a partner seeds the team.
    assigned = operator.post(
        "/api/assignments/",
        {"user": str(person.pk), "client": str(client_a.pk)},
        content_type="application/json",
    )
    assert assigned.status_code == 201
    assert StaffAssignment.objects.filter(user=person, client=client_a).exists()

    # 7. Now the new colleague sees the client, and is audited all the way.
    visible = browser.get("/api/clients/").json()["clients"]
    assert [row["display_name"] for row in visible] == ["Alpha Ltd"]
    for action in (
        AuditAction.USER_INVITED,
        AuditAction.USER_ACTIVATED,
        AuditAction.MFA_ENROLLED,
        AuditAction.CLIENT_ASSIGNMENT_CHANGED,
    ):
        assert AuditLog.objects.filter(action=action).exists(), action


@pytest.mark.django_db
def test_a_new_client_user_is_onboarded_end_to_end(partner, client_a):
    """Invite, accept, sign in, then be granted the client."""
    operator = _browser()
    operator.force_login(partner)
    operator.post(
        "/api/users/invite/",
        {"email": "new.client@example.com", "name": "New Client", "role": "client"},
        content_type="application/json",
    )
    person = User.objects.get(email="new.client@example.com")
    assert person.is_staff is False  # no Django admin for a client

    raw = issue_token(person, AccountToken.Kind.INVITE)
    _browser().post(
        "/api/auth/invite/accept/",
        {"token": raw, "password": "a-long-enough-password"},
        content_type="application/json",
    )

    # A client needs no second factor: a password alone completes sign-in.
    browser = _browser()
    sign_in = browser.post(
        "/api/auth/login/",
        {"email": person.email, "password": "a-long-enough-password"},
        content_type="application/json",
    )
    assert sign_in.json()["status"] == "ok"

    # Invited but not yet granted a client: nothing to see.
    assert browser.get("/api/clients/").json()["clients"] == []

    granted = operator.post(
        "/api/memberships/",
        {"user": str(person.pk), "client": str(client_a.pk)},
        content_type="application/json",
    )
    assert granted.status_code == 201
    assert ClientMembership.objects.filter(user=person, client=client_a).exists()

    visible = browser.get("/api/clients/").json()["clients"]
    assert [row["display_name"] for row in visible] == ["Alpha Ltd"]
    assert AuditLog.objects.filter(action=AuditAction.MEMBERSHIP_GRANTED).exists()


@pytest.mark.django_db
def test_an_unverified_client_is_kept_out_until_the_address_is_confirmed(partner, client_a):
    """A client created outside the invitation flow cannot use the portal.

    Accepting an invitation sets ``email_verified_at``. If an account reaches
    the portal some other way, the permission gate and the session endpoint
    both refuse it, and the resend endpoint is how it recovers.
    """
    operator = _browser()
    operator.force_login(partner)
    person = User.objects.create_user(
        "side.door@example.com", "Side Door", password="a-long-enough-password", role=Role.CLIENT
    )
    ClientMembership.objects.create(user=person, client=client_a)
    assert person.is_email_verified is False

    browser = _browser()
    sign_in = browser.post(
        "/api/auth/login/",
        {"email": person.email, "password": "a-long-enough-password"},
        content_type="application/json",
    )
    assert sign_in.json()["status"] == "email_unverified"
    assert browser.get("/api/clients/").status_code == 403
    assert browser.get("/api/auth/session/").json()["status"] == "email_unverified"

    # The session is enough to ask for a new link, and nothing more.
    resent = browser.post("/api/auth/verify-email/resend/", content_type="application/json")
    assert resent.status_code == 200
    assert AccountToken.objects.filter(
        user=person, kind=AccountToken.Kind.VERIFY, used_at__isnull=True
    ).exists()

    # The mail carries the raw token; only its hash is stored, so mint one the
    # way the endpoint did and confirm with that.
    raw = issue_token(person, AccountToken.Kind.VERIFY)
    verified = browser.post(
        "/api/auth/verify-email/", {"token": raw}, content_type="application/json"
    )
    assert verified.status_code == 200
    person.refresh_from_db()
    assert person.is_email_verified
    assert browser.get("/api/clients/").status_code == 200


@pytest.mark.django_db
def test_a_client_company_can_be_created_for_a_client(partner, client_a):
    """Step 1 of onboarding a company: the entity the work is filed against."""
    operator = _browser()
    operator.force_login(partner)
    response = operator.post(
        f"/api/clients/{client_a.pk}/companies/",
        {
            "legal_name": "Alpha Trading Ltd",
            "reg_no": "CS123456",
            "tin": "C0012345678",
            "year_end": "12-31",
            "currency": "GHS",
        },
        content_type="application/json",
    )
    assert response.status_code == 201
    assert ClientCompany.objects.filter(client=client_a, legal_name="Alpha Trading Ltd").exists()
    assert client_a.companies.count() == 1
