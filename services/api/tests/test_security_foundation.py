"""Cross-cutting: BFF header, envelope encryption, and a role x endpoint IDOR sweep."""

import pytest
from django.test import Client as DjangoClient

from accounts.models import Role
from config import encryption
from tests.conftest import make_mfa_user, make_user

# --- BFF-only API surface ---------------------------------------------------------


@pytest.mark.django_db
def test_api_requires_the_bff_header_when_configured(settings):
    settings.BFF_SHARED_SECRET = "shared-secret"
    client = DjangoClient()
    blocked = client.get("/api/clients/")
    assert blocked.status_code == 403
    assert blocked.json()["detail"]


@pytest.mark.django_db
def test_api_accepts_the_matching_bff_header(settings, partner):
    settings.BFF_SHARED_SECRET = "shared-secret"
    client = DjangoClient()
    client.force_login(partner)
    response = client.get("/api/clients/", HTTP_X_BFF_SECRET="shared-secret")
    assert response.status_code == 200


@pytest.mark.django_db
def test_health_is_open_without_the_bff_header(settings):
    settings.BFF_SHARED_SECRET = "shared-secret"
    assert DjangoClient().get("/health/").status_code == 200


@pytest.mark.django_db
def test_login_post_without_the_bff_header_is_refused(settings):
    """A browser POST straight to the Django auth endpoint has no secret.

    The login views are CSRF-exempt (the BFF calls them server-to-server), so
    the BFF header is the boundary that stops a cross-site browser POST from
    reaching them when it is configured — as it is in production.
    """
    settings.BFF_SHARED_SECRET = "shared-secret"
    response = DjangoClient().post(
        "/api/auth/login/",
        {"email": "someone@example.com", "password": "whatever"},
        content_type="application/json",
    )
    assert response.status_code == 403
    assert response.json()["detail"]


# --- envelope encryption ----------------------------------------------------------


def test_encryption_round_trip(settings):
    settings.FIELD_ENCRYPTION_KEY = "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE="
    encryption.reset_encryption_cache()
    ciphertext = encryption.encrypt_text("sensitive value")
    assert ciphertext != "sensitive value"
    assert encryption.decrypt_text(ciphertext) == "sensitive value"


def test_encryption_supports_key_rotation(settings):
    import base64
    import os

    from cryptography.fernet import Fernet

    old = base64.urlsafe_b64encode(os.urandom(32)).decode()
    new = base64.urlsafe_b64encode(os.urandom(32)).decode()
    settings.FIELD_ENCRYPTION_KEY = old
    encryption.reset_encryption_cache()
    ciphertext = encryption.encrypt_text("rotate me")

    # Prepend the new key: it encrypts, the old key still decrypts.
    settings.FIELD_ENCRYPTION_KEY = f"{new},{old}"
    encryption.reset_encryption_cache()
    assert encryption.decrypt_text(ciphertext) == "rotate me"
    assert encryption.encrypt_text("fresh") != ciphertext
    _ = Fernet


def test_missing_key_is_a_hard_error(settings):
    settings.FIELD_ENCRYPTION_KEY = ""
    encryption.reset_encryption_cache()
    with pytest.raises(encryption.EncryptionConfigurationError):
        encryption.encrypt_text("x")
    settings.FIELD_ENCRYPTION_KEY = "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE="
    encryption.reset_encryption_cache()


# --- IDOR sweep: every role, every client-owned endpoint --------------------------

CLIENT_OWNED_GETS = [
    "/api/clients/{client}/",
    "/api/clients/{client}/companies/",
    "/api/documents/?client={client}",
    "/api/threads/?client={client}",
    "/api/tasks/?client={client}",
    "/api/appointments/?client={client}",
    "/api/client-requests/?client={client}",
    "/api/document-requests/?client={client}",
]


@pytest.mark.django_db
@pytest.mark.parametrize("path", CLIENT_OWNED_GETS)
@pytest.mark.parametrize("role", [Role.MANAGER, Role.STAFF, Role.CLIENT])
def test_cross_tenant_gets_are_404_or_empty(api_client, path, role, client_b):
    email = f"sweep-{role}@example.com"
    user = make_user(email) if role == Role.CLIENT else make_mfa_user(email, role=role)
    api_client.force_login(user)
    response = api_client.get(path.format(client=client_b.pk))
    if response.status_code == 200:
        # List endpoints return no rows for an unauthorised client.
        body = response.json()
        for key, value in body.items():
            if isinstance(value, list):
                assert value == [], f"{path} leaked rows: {body}"
            elif key == "client":
                raise AssertionError(f"{path} leaked a client object")
    else:
        assert response.status_code in {403, 404}


@pytest.mark.django_db
def test_partner_may_traverse_every_client(api_client, partner, client_b):
    # A partner is authorised for every client; that is not a leak.
    api_client.force_login(partner)
    assert api_client.get(f"/api/clients/{client_b.pk}/").status_code == 200


@pytest.mark.django_db
@pytest.mark.parametrize("role", [Role.MANAGER, Role.STAFF, Role.CLIENT])
def test_client_cannot_create_clients_unless_partner(api_client, role):
    email = f"create-{role}@example.com"
    user = make_user(email) if role == Role.CLIENT else make_mfa_user(email, role=role)
    api_client.force_login(user)
    response = api_client.post(
        "/api/clients/", {"display_name": "Sneaky"}, content_type="application/json"
    )
    assert response.status_code == 404


@pytest.mark.django_db
def test_unauthenticated_portal_access_is_refused(api_client):
    response = api_client.get("/api/clients/")
    assert response.status_code in {401, 403}


@pytest.mark.django_db
def test_bff_header_and_extension_points_documented():
    # The portal proxy allow-list must include every path the UI calls. This is
    # enforced in the web test suite; here we assert the API exposes the CSRF
    # token the BFF needs to set X-CSRFToken.
    client = DjangoClient()
    response = client.get("/api/auth/csrf/")
    assert response.status_code == 200
    assert response.json()["csrfToken"]
