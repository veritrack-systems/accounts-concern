"""Production boot checks for encryption keys and the BFF shared secret."""

import pytest

from config.checks import (
    DEV_FALLBACK_ENCRYPTION_KEY,
    MIN_BFF_SHARED_SECRET_LENGTH,
    TEST_FALLBACK_ENCRYPTION_KEY,
    assert_production_settings,
)

REAL_KEY = "rcXQhqDa0wCE7BLErSaBnMxGzjKc2Lp_yvdmtQg52zQ="
OTHER_REAL_KEY = "AgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgI="


def production_env(**overrides: str | None) -> dict[str, str]:
    env = {
        "DJANGO_SECRET_KEY": "x" * 40,
        "ALLOWED_HOSTS": "accounts-concern.onrender.com",
        "DATABASE_URL": "postgres://db.invalid/app",
        "TURNSTILE_SECRET_KEY": "real-secret-from-the-host",
        "BFF_SHARED_SECRET": "x" * MIN_BFF_SHARED_SECRET_LENGTH,
        "FIELD_ENCRYPTION_KEY": REAL_KEY,
        "R2_BUCKET": "private-documents",
        "R2_ENDPOINT_URL": "https://account.r2.cloudflarestorage.com",
        "R2_ACCESS_KEY_ID": "access-key-id",
        "R2_SECRET_ACCESS_KEY": "secret-access-key",
        "WEBAUTHN_RP_ID": "portal.example.test",
        "WEBAUTHN_ORIGINS": "https://portal.example.test",
        "ADMIN_URL": "manage-internal/",
        "PORTAL_BASE_URL": "https://portal.example.test",
        "CSRF_TRUSTED_ORIGINS": "https://portal.example.test",
        "RESEND_API_KEY": "re_test_key",
        "DEFAULT_FROM_EMAIL": "website@example.com",
    }
    for key, value in overrides.items():
        if value is None:
            env.pop(key, None)
        else:
            env[key] = value
    return env


def test_accepts_a_real_key_and_a_long_enough_bff_secret():
    assert_production_settings(production_env())


@pytest.mark.parametrize("key", [DEV_FALLBACK_ENCRYPTION_KEY, TEST_FALLBACK_ENCRYPTION_KEY])
def test_rejects_published_fallback_encryption_keys(key):
    with pytest.raises(RuntimeError, match="FIELD_ENCRYPTION_KEY"):
        assert_production_settings(production_env(FIELD_ENCRYPTION_KEY=key))


@pytest.mark.parametrize("key", [DEV_FALLBACK_ENCRYPTION_KEY, TEST_FALLBACK_ENCRYPTION_KEY])
def test_rejects_published_fallback_keys_in_a_rotation_list(key):
    with pytest.raises(RuntimeError, match="FIELD_ENCRYPTION_KEY"):
        assert_production_settings(production_env(FIELD_ENCRYPTION_KEY=f"{OTHER_REAL_KEY},{key}"))


def test_accepts_a_rotation_list_of_non_published_keys():
    assert_production_settings(
        production_env(FIELD_ENCRYPTION_KEY=f"{OTHER_REAL_KEY},{REAL_KEY}")
    )


@pytest.mark.parametrize(
    "secret",
    [None, "", "   ", "x" * (MIN_BFF_SHARED_SECRET_LENGTH - 1)],
)
def test_requires_a_long_enough_bff_shared_secret(secret):
    with pytest.raises(RuntimeError, match="BFF_SHARED_SECRET"):
        assert_production_settings(production_env(BFF_SHARED_SECRET=secret))


def test_accepts_a_32_character_bff_shared_secret():
    assert_production_settings(
        production_env(BFF_SHARED_SECRET="y" * MIN_BFF_SHARED_SECRET_LENGTH)
    )


def test_production_requires_csrf_trusted_origins():
    import pytest

    with pytest.raises(RuntimeError, match="CSRF_TRUSTED_ORIGINS"):
        assert_production_settings(production_env(CSRF_TRUSTED_ORIGINS=None))
