"""ALLOWED_HOSTS validation at production boot.

A malformed entry passes an "is it set?" check and then answers every request
with HTTP 400, which looks like a healthy deploy. These tests pin the forms
that Django rejects at request time to a build-time failure instead.
"""

import pytest

from config.checks import assert_production_settings
from tests.conftest import generated_encryption_key


def production_env(**overrides: str | None) -> dict[str, str]:
    env = {
        "DJANGO_SECRET_KEY": "x" * 40,
        "ALLOWED_HOSTS": "api.invalid",
        "DATABASE_URL": "postgres://db.invalid/app",
        "TURNSTILE_SECRET_KEY": "real-secret-from-the-host",
        "BFF_SHARED_SECRET": "x" * 32,
        "FIELD_ENCRYPTION_KEY": generated_encryption_key(),
        "R2_BUCKET": "private-documents",
        "R2_ENDPOINT_URL": "https://account.r2.cloudflarestorage.com",
        "R2_ACCESS_KEY_ID": "access-key-id",
        "R2_SECRET_ACCESS_KEY": "secret-access-key",
        "WEBAUTHN_RP_ID": "portal.invalid",
        "WEBAUTHN_ORIGINS": "https://portal.invalid",
        "ADMIN_URL": "manage-internal/",
        "PORTAL_BASE_URL": "https://portal.invalid",
        "CSRF_TRUSTED_ORIGINS": "https://portal.invalid",
        "RESEND_API_KEY": "re_test_key",
        "DEFAULT_FROM_EMAIL": "website@example.com",
    }
    for key, value in overrides.items():
        if value is None:
            env.pop(key, None)
        else:
            env[key] = value
    return env


@pytest.mark.parametrize(
    "hosts",
    [
        "api.invalid",
        "www.practice.invalid,api.invalid",
        ".onrender.com",
        "localhost",
        "127.0.0.1",
        "api.hosting.invalid",
    ],
)
def test_accepts_valid_hosts(hosts):
    assert_production_settings(production_env(ALLOWED_HOSTS=hosts))


@pytest.mark.parametrize(
    ("hosts", "message"),
    [
        ("https://api.invalid", "scheme"),
        ("http://www.practice.invalid", "scheme"),
        ("api.invalid/", "path"),
        ("www.practice.invalid/portal", "path"),
        ("api.invalid:10000", "port"),
        ("www.practice.invalid:443", "port"),
        ("api.invalid,", "empty entry"),
        (",www.practice.invalid", "empty entry"),
        ("www.practice.invalid,,api.invalid", "empty entry"),
        ("   ", "Set ALLOWED_HOSTS"),
        ("", "Set ALLOWED_HOSTS"),
        ("_bad_host.com", "not a valid hostname"),
        ("-leading.example.com", "not a valid hostname"),
        ("trailing-.example.com", "not a valid hostname"),
        ("has space.example.com", "spaces"),
    ],
)
def test_rejects_forms_django_would_answer_with_400(hosts, message):
    with pytest.raises(RuntimeError, match=message):
        assert_production_settings(production_env(ALLOWED_HOSTS=hosts))


def test_rejection_names_the_offending_entry():
    with pytest.raises(RuntimeError) as raised:
        assert_production_settings(
            production_env(ALLOWED_HOSTS="https://api.invalid")
        )
    assert "api.invalid" in str(raised.value)


def test_rejects_the_published_development_encryption_key():
    """The dev fallback key is in the repo, so ciphertext under it is public."""
    with pytest.raises(RuntimeError, match="development fallback key"):
        assert_production_settings(
            production_env(FIELD_ENCRYPTION_KEY="MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=")
        )


def test_rejects_the_development_key_anywhere_in_a_rotation_list():
    with pytest.raises(RuntimeError, match="development fallback key"):
        assert_production_settings(
            production_env(
                FIELD_ENCRYPTION_KEY=(
                    "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI="
                    ",MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
                )
            )
        )


def test_accepts_a_rotation_list_of_real_keys():
    assert_production_settings(
        production_env(
            FIELD_ENCRYPTION_KEY=(
                "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI="
                f",{generated_encryption_key()}"
            )
        )
    )


@pytest.mark.parametrize(
    ("value", "message"),
    [
        (None, "Set PORTAL_BASE_URL"),
        ("", "Set PORTAL_BASE_URL"),
        ("   ", "Set PORTAL_BASE_URL"),
        ("http://www.example.com", "https"),
        ("https://www.example.com/", "must not end with a slash"),
        ("http://127.0.0.1:3000", "https"),
        ("https://localhost:3000", "not localhost"),
    ],
)
def test_rejects_a_portal_base_url_that_would_break_email_links(value, message):
    """Every invite and reset link is built from PORTAL_BASE_URL.

    Unset it silently falls back to http://127.0.0.1:3000, which sends every
    recipient a link to their own machine.
    """
    with pytest.raises(RuntimeError, match=message):
        assert_production_settings(production_env(PORTAL_BASE_URL=value))


def test_accepts_a_public_https_portal_base_url():
    assert_production_settings(production_env(PORTAL_BASE_URL="https://www.practice.invalid"))
