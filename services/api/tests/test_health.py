import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import check_password
from django.test import Client
from django.urls import reverse

from config.checks import TURNSTILE_TEST_SECRET, assert_production_settings


@pytest.mark.django_db
def test_health_ok():
    response = Client().get("/health/")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}
    assert response["X-Content-Type-Options"] == "nosniff"
    assert response["X-Frame-Options"] == "DENY"


@pytest.mark.django_db
def test_admin_is_not_on_the_default_path():
    client = Client()
    assert client.get("/admin/").status_code == 404
    response = client.get("/manage-internal/")
    assert response.status_code in {200, 302}


@pytest.mark.django_db
def test_passwords_use_argon2id():
    user = get_user_model().objects.create_user(
        "staffer",
        "staffer@example.com",
        "correct-horse-battery",
    )
    assert user.password.startswith("argon2")
    assert check_password("correct-horse-battery", user.password)


def test_password_min_length_and_default_permission(settings):
    minimum = next(
        item
        for item in settings.AUTH_PASSWORD_VALIDATORS
        if item["NAME"].endswith("MinimumLengthValidator")
    )
    assert minimum["OPTIONS"]["min_length"] == 12
    assert settings.REST_FRAMEWORK["DEFAULT_PERMISSION_CLASSES"] == [
        "rest_framework.permissions.IsAuthenticated"
    ]
    assert settings.PASSWORD_HASHERS[0].endswith("Argon2PasswordHasher")


def test_production_settings_reject_placeholder_secrets():
    with pytest.raises(RuntimeError):
        assert_production_settings(
            {
                "DJANGO_SECRET_KEY": "x" * 40,
                "ALLOWED_HOSTS": "example.com",
                "DATABASE_URL": "postgres://db.invalid/app",
                "TURNSTILE_SECRET_KEY": TURNSTILE_TEST_SECRET,
            }
        )
    assert_production_settings(
        {
            "DJANGO_SECRET_KEY": "x" * 40,
            "ALLOWED_HOSTS": "example.com",
            "DATABASE_URL": "postgres://db.invalid/app",
            "TURNSTILE_SECRET_KEY": "real-secret-from-the-host",
            "BFF_SHARED_SECRET": "x" * 32,
            "FIELD_ENCRYPTION_KEY": "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
            "R2_BUCKET": "private-documents",
            "R2_ENDPOINT_URL": "https://account.r2.cloudflarestorage.com",
            "R2_ACCESS_KEY_ID": "access-key-id",
            "R2_SECRET_ACCESS_KEY": "secret-access-key",
            "WEBAUTHN_RP_ID": "portal.example.test",
            "WEBAUTHN_ORIGINS": "https://portal.example.test",
            "ADMIN_URL": "manage-internal/",
            "EMAIL_HOST": "smtp.invalid",
            "EMAIL_PORT": "587",
            "EMAIL_HOST_USER": "apikey",
            "EMAIL_HOST_PASSWORD": "secret-value",
            "EMAIL_USE_TLS": "true",
            "EMAIL_TIMEOUT": "10",
            "DEFAULT_FROM_EMAIL": "website@example.com",
        }
    )


def test_named_routes():
    assert reverse("health") == "/health/"
    assert reverse("contact") == "/api/contact/"
    assert reverse("booking") == "/api/bookings/"
