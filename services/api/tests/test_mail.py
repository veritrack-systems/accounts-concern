import os
import subprocess
import sys
from pathlib import Path

import pytest

from config.checks import assert_production_settings
from config.mail import SMTP_BACKEND, email_settings_from_env

API_ROOT = Path(__file__).resolve().parents[1]


def production_env(**overrides: str | None) -> dict[str, str]:
    env = {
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
        "EMAIL_USE_SSL": "false",
        "EMAIL_TIMEOUT": "10",
        "DEFAULT_FROM_EMAIL": "website@example.com",
    }
    for key, value in overrides.items():
        if value is None:
            env.pop(key, None)
        else:
            env[key] = value
    return env


def test_email_settings_follow_the_environment():
    parsed = email_settings_from_env(
        {
            "EMAIL_HOST": "smtp.invalid",
            "EMAIL_PORT": "587",
            "EMAIL_HOST_USER": " apikey ",
            "EMAIL_HOST_PASSWORD": "secret-value",
            "EMAIL_USE_TLS": "true",
            "EMAIL_USE_SSL": "false",
            "EMAIL_TIMEOUT": "10",
            "DEFAULT_FROM_EMAIL": "website@example.com",
        }
    )
    assert parsed == {
        "EMAIL_HOST": "smtp.invalid",
        "EMAIL_PORT": 587,
        "EMAIL_HOST_USER": "apikey",
        "EMAIL_HOST_PASSWORD": "secret-value",
        "EMAIL_USE_TLS": True,
        "EMAIL_USE_SSL": False,
        "EMAIL_TIMEOUT": 10.0,
        "DEFAULT_FROM_EMAIL": "website@example.com",
    }


def test_missing_email_settings_keep_django_defaults():
    parsed = email_settings_from_env({})
    assert parsed["EMAIL_HOST"] == "localhost"
    assert parsed["EMAIL_PORT"] == 25
    assert parsed["EMAIL_HOST_USER"] == ""
    assert parsed["EMAIL_HOST_PASSWORD"] == ""
    assert parsed["EMAIL_USE_TLS"] is False
    assert parsed["EMAIL_USE_SSL"] is False
    assert parsed["EMAIL_TIMEOUT"] is None
    assert parsed["DEFAULT_FROM_EMAIL"] == "website@localhost"


def test_production_accepts_implicit_tls_on_port_587():
    assert_production_settings(production_env(EMAIL_USE_SSL=None))


def test_production_accepts_ssl_on_port_465():
    assert_production_settings(
        production_env(EMAIL_PORT="465", EMAIL_USE_TLS="false", EMAIL_USE_SSL="true")
    )


@pytest.mark.parametrize(
    ("overrides", "message"),
    [
        ({"EMAIL_HOST": ""}, "EMAIL_HOST"),
        ({"EMAIL_HOST": "localhost"}, "EMAIL_HOST"),
        ({"EMAIL_HOST": "127.0.0.1"}, "EMAIL_HOST"),
        ({"EMAIL_HOST": "smtp://smtp.invalid"}, "EMAIL_HOST"),
        ({"EMAIL_PORT": ""}, "EMAIL_PORT"),
        ({"EMAIL_PORT": "0"}, "EMAIL_PORT"),
        ({"EMAIL_PORT": "smtp"}, "EMAIL_PORT"),
        ({"EMAIL_HOST_USER": " "}, "EMAIL_HOST_USER"),
        ({"EMAIL_HOST_PASSWORD": ""}, "EMAIL_HOST_PASSWORD"),
        ({"EMAIL_USE_TLS": "true", "EMAIL_USE_SSL": "true"}, "only one"),
        ({"EMAIL_USE_TLS": "false", "EMAIL_USE_SSL": "false"}, "EMAIL_USE_TLS"),
        ({"EMAIL_USE_TLS": "maybe"}, "EMAIL_USE_TLS"),
        ({"EMAIL_PORT": "465", "EMAIL_USE_TLS": "true", "EMAIL_USE_SSL": "false"}, "465"),
        ({"EMAIL_PORT": "587", "EMAIL_USE_TLS": "false", "EMAIL_USE_SSL": "true"}, "587"),
        ({"EMAIL_TIMEOUT": ""}, "EMAIL_TIMEOUT"),
        ({"EMAIL_TIMEOUT": "0"}, "EMAIL_TIMEOUT"),
        ({"EMAIL_TIMEOUT": "120"}, "EMAIL_TIMEOUT"),
        ({"EMAIL_TIMEOUT": "nan"}, "EMAIL_TIMEOUT"),
        ({"DEFAULT_FROM_EMAIL": "website@localhost"}, "DEFAULT_FROM_EMAIL"),
        ({"DEFAULT_FROM_EMAIL": "not-an-email"}, "DEFAULT_FROM_EMAIL"),
    ],
)
def test_production_rejects_incomplete_smtp_settings(overrides, message):
    with pytest.raises(RuntimeError, match=message):
        assert_production_settings(production_env(**overrides))


def test_smtp_password_is_not_echoed_when_missing():
    with pytest.raises(RuntimeError, match="EMAIL_HOST_PASSWORD") as raised:
        assert_production_settings(production_env(EMAIL_HOST_PASSWORD=""))
    assert "secret-value" not in str(raised.value)


def test_non_smtp_backend_skips_the_host_check():
    assert_production_settings(
        production_env(
            EMAIL_BACKEND="django.core.mail.backends.console.EmailBackend",
            EMAIL_HOST="",
            EMAIL_PORT="",
            EMAIL_HOST_USER="",
            EMAIL_HOST_PASSWORD="",
            EMAIL_USE_TLS="",
            EMAIL_TIMEOUT="",
        )
    )


def test_non_smtp_backend_still_requires_a_real_from_address():
    with pytest.raises(RuntimeError, match="DEFAULT_FROM_EMAIL"):
        assert_production_settings(
            production_env(
                EMAIL_BACKEND="django.core.mail.backends.console.EmailBackend",
                DEFAULT_FROM_EMAIL="website@localhost",
            )
        )


def _run_prod_settings(env: dict[str, str]) -> subprocess.CompletedProcess[str]:
    child_env = {
        "PATH": os.environ.get("PATH", ""),
        "HOME": os.environ.get("HOME", ""),
        "PYTHONPATH": str(API_ROOT),
        "PYTHONDONTWRITEBYTECODE": "1",
    }
    child_env.update(env)
    script = """
import config.settings.prod as prod
print(prod.EMAIL_BACKEND)
print(prod.EMAIL_HOST)
print(prod.EMAIL_PORT)
print(prod.EMAIL_HOST_USER)
print(prod.EMAIL_HOST_PASSWORD)
print(prod.EMAIL_USE_TLS)
print(prod.EMAIL_USE_SSL)
print(prod.EMAIL_TIMEOUT)
print(prod.DEFAULT_FROM_EMAIL)
print(prod.DEBUG)
"""
    return subprocess.run(
        [sys.executable, "-c", script],
        check=False,
        capture_output=True,
        text=True,
        env=child_env,
        cwd=API_ROOT,
    )


def test_production_module_applies_smtp_settings():
    result = _run_prod_settings(production_env())
    assert result.returncode == 0, result.stderr
    assert result.stdout.splitlines() == [
        SMTP_BACKEND,
        "smtp.invalid",
        "587",
        "apikey",
        "secret-value",
        "True",
        "False",
        "10.0",
        "website@example.com",
        "False",
    ]


def test_production_module_refuses_to_boot_without_a_host():
    result = _run_prod_settings(production_env(EMAIL_HOST=""))
    assert result.returncode != 0
    assert "EMAIL_HOST" in result.stderr
    assert "secret-value" not in result.stderr
