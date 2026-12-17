import io
import json
import os
import subprocess
import sys
from pathlib import Path
from urllib import error

import pytest
from django.core.exceptions import ImproperlyConfigured
from django.core.mail import EmailMessage, EmailMultiAlternatives
from django.test import override_settings

from config.checks import assert_production_settings
from config.email_backends import EmailDeliveryError, ResendEmailBackend
from config.mail import RESEND_BACKEND, email_settings_from_env
from tests.conftest import generated_encryption_key

API_ROOT = Path(__file__).resolve().parents[1]


def production_env(**overrides: str | None) -> dict[str, str]:
    env = {
        "DJANGO_SECRET_KEY": "x" * 40,
        "ALLOWED_HOSTS": "example.com",
        "DATABASE_URL": "postgres://db.invalid/app",
        "TURNSTILE_SECRET_KEY": "real-secret-from-the-host",
        "BFF_SHARED_SECRET": "x" * 32,
        "FIELD_ENCRYPTION_KEY": generated_encryption_key(),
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
        "RESEND_BASE_URL": "https://api.resend.test",
        "RESEND_TIMEOUT": "10",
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
            "RESEND_API_KEY": " re_test_key ",
            "RESEND_BASE_URL": "https://api.resend.test/",
            "RESEND_TIMEOUT": "10",
            "DEFAULT_FROM_EMAIL": "website@example.com",
        }
    )
    assert parsed == {
        "DEFAULT_FROM_EMAIL": "website@example.com",
        "RESEND_API_KEY": "re_test_key",
        "RESEND_BASE_URL": "https://api.resend.test",
        "RESEND_TIMEOUT": 10.0,
    }


def test_missing_email_settings_keep_safe_defaults():
    parsed = email_settings_from_env({})
    assert parsed["DEFAULT_FROM_EMAIL"] == "website@localhost"
    assert parsed["RESEND_API_KEY"] == ""
    assert parsed["RESEND_BASE_URL"] == "https://api.resend.com"
    assert parsed["RESEND_TIMEOUT"] == 10.0


def test_production_accepts_a_resend_configuration():
    assert_production_settings(production_env())


@pytest.mark.parametrize(
    ("overrides", "message"),
    [
        ({"RESEND_API_KEY": ""}, "RESEND_API_KEY"),
        ({"RESEND_API_KEY": "   "}, "RESEND_API_KEY"),
        ({"RESEND_BASE_URL": "http://api.resend.test"}, "https"),
        ({"RESEND_TIMEOUT": "0"}, "RESEND_TIMEOUT"),
        ({"RESEND_TIMEOUT": "120"}, "RESEND_TIMEOUT"),
        ({"RESEND_TIMEOUT": "nan"}, "RESEND_TIMEOUT"),
        ({"DEFAULT_FROM_EMAIL": "website@localhost"}, "DEFAULT_FROM_EMAIL"),
        ({"DEFAULT_FROM_EMAIL": "not-an-email"}, "DEFAULT_FROM_EMAIL"),
    ],
)
def test_production_rejects_incomplete_resend_settings(overrides, message):
    with pytest.raises(RuntimeError, match=message):
        assert_production_settings(production_env(**overrides))


def test_resend_api_key_is_not_echoed():
    with pytest.raises(RuntimeError, match="RESEND_BASE_URL") as raised:
        assert_production_settings(production_env(RESEND_BASE_URL="http://api.resend.test"))
    assert "re_test_key" not in str(raised.value)


def test_production_rejects_the_all_zero_test_encryption_key():
    """The all-zero key is published in the test settings and fixtures.

    Production must not encrypt real TOTP secrets or identity numbers under it.
    """
    with pytest.raises(RuntimeError, match="(?i)FIELD_ENCRYPTION_KEY|test key|all-zero|published"):
        assert_production_settings(
            production_env(
                FIELD_ENCRYPTION_KEY="AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE="
            )
        )


def test_production_rejects_a_short_bff_shared_secret():
    with pytest.raises(RuntimeError, match="BFF_SHARED_SECRET"):
        assert_production_settings(production_env(BFF_SHARED_SECRET="too-short"))
    with pytest.raises(RuntimeError, match="BFF_SHARED_SECRET"):
        assert_production_settings(production_env(BFF_SHARED_SECRET="x" * 31))


def test_production_accepts_a_32_char_bff_shared_secret():
    assert_production_settings(production_env(BFF_SHARED_SECRET="x" * 32))


def test_backend_requires_an_api_key():
    with override_settings(RESEND_API_KEY=""):
        with pytest.raises(ImproperlyConfigured):
            ResendEmailBackend()


class FakeResponse:
    def __init__(self, body: bytes = b'{"id":"message-id"}'):
        self._body = body

    def read(self) -> bytes:
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *args) -> bool:
        return False


def test_backend_posts_the_resend_payload(monkeypatch):
    captured: list[tuple[object, float]] = []

    def fake_urlopen(request, timeout):
        captured.append((request, timeout))
        return FakeResponse()

    monkeypatch.setattr("config.email_backends.request.urlopen", fake_urlopen)
    message = EmailMultiAlternatives(
        subject="Your portal invitation",
        body="plain text",
        from_email="info@example.com",
        to=["client@example.com"],
        cc=["manager@example.com"],
        reply_to=["reply@example.com"],
    )
    message.attach_alternative("<p>Hello</p>", "text/html")
    message.attach("note.txt", b"hello", "text/plain")

    with override_settings(
        RESEND_API_KEY="re_test_key",
        RESEND_BASE_URL="https://api.resend.test",
        RESEND_TIMEOUT=7,
        DEFAULT_FROM_EMAIL="info@example.com",
    ):
        assert ResendEmailBackend().send_messages([message]) == 1

    request, timeout = captured[0]
    assert request.full_url == "https://api.resend.test/emails"
    assert request.method == "POST"
    assert request.headers["Authorization"] == "Bearer re_test_key"
    assert request.headers["Content-type"] == "application/json"
    assert timeout == 7.0
    assert json.loads(request.data) == {
        "from": "info@example.com",
        "to": ["client@example.com"],
        "cc": ["manager@example.com"],
        "subject": "Your portal invitation",
        "text": "plain text",
        "reply_to": "reply@example.com",
        "html": "<p>Hello</p>",
        "attachments": [
            {"filename": "note.txt", "content": "aGVsbG8=", "content_type": "text/plain"}
        ],
    }


def test_backend_raises_the_resend_error(monkeypatch):
    def fake_urlopen(request, timeout):
        raise error.HTTPError(
            "https://api.resend.test/emails",
            422,
            "Unprocessable Entity",
            {},
            io.BytesIO(b'{"message":"Invalid from address"}'),
        )

    monkeypatch.setattr("config.email_backends.request.urlopen", fake_urlopen)
    message = EmailMessage("Hello", "Body", "info@example.com", ["client@example.com"])

    with override_settings(RESEND_API_KEY="re_test_key", DEFAULT_FROM_EMAIL="info@example.com"):
        with pytest.raises(EmailDeliveryError, match="Invalid from address"):
            ResendEmailBackend().send_messages([message])


def test_backend_fail_silently_returns_zero(monkeypatch):
    def fake_urlopen(request, timeout):
        raise error.URLError("dns failure")

    monkeypatch.setattr("config.email_backends.request.urlopen", fake_urlopen)
    message = EmailMessage("Hello", "Body", "info@example.com", ["client@example.com"])

    with override_settings(RESEND_API_KEY="re_test_key", DEFAULT_FROM_EMAIL="info@example.com"):
        backend = ResendEmailBackend(fail_silently=True)
        assert backend.send_messages([message]) == 0


def test_backend_refuses_a_message_without_recipients():
    message = EmailMessage("Hello", "Body", "info@example.com", [])
    with override_settings(RESEND_API_KEY="re_test_key", DEFAULT_FROM_EMAIL="info@example.com"):
        with pytest.raises(EmailDeliveryError, match="no recipients"):
            ResendEmailBackend().send_messages([message])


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
print(prod.RESEND_API_KEY)
print(prod.RESEND_BASE_URL)
print(prod.RESEND_TIMEOUT)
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


def test_production_module_uses_resend():
    result = _run_prod_settings(production_env())
    assert result.returncode == 0, result.stderr
    assert result.stdout.splitlines() == [
        RESEND_BACKEND,
        "re_test_key",
        "https://api.resend.test",
        "10.0",
        "website@example.com",
        "False",
    ]


def test_production_module_refuses_to_boot_without_a_resend_key():
    result = _run_prod_settings(production_env(RESEND_API_KEY=None))
    assert result.returncode != 0
    assert "RESEND_API_KEY" in result.stderr
    assert "re_test_key" not in result.stderr
