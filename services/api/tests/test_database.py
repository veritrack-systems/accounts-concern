import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from config.database import NEON_CONN_MAX_AGE, database_from_url
from tests.conftest import generated_encryption_key

API_ROOT = Path(__file__).resolve().parents[1]

POOLED = (
    "postgresql://user:secret@ep-example-pooler.eu-central-1.aws.neon.tech/neondb"
    "?sslmode=require&channel_binding=require"
)
DIRECT = (
    "postgresql://user:secret@ep-example.eu-central-1.aws.neon.tech/neondb"
    "?sslmode=require&channel_binding=require"
)
POOLED_WITHOUT_QUERY = (
    "postgres://user:secret@ep-example-pooler.c-3.eu-central-1.aws.neon.tech/neondb"
)


def test_pooled_neon_url_requires_ssl_and_disables_server_side_cursors():
    config = database_from_url(POOLED)
    assert config["ENGINE"] == "django.db.backends.postgresql"
    assert config["HOST"] == "ep-example-pooler.eu-central-1.aws.neon.tech"
    assert config["NAME"] == "neondb"
    assert config["OPTIONS"]["sslmode"] == "require"
    assert config["OPTIONS"]["channel_binding"] == "require"
    assert config["CONN_MAX_AGE"] == NEON_CONN_MAX_AGE
    assert config["CONN_HEALTH_CHECKS"] is True
    assert config["DISABLE_SERVER_SIDE_CURSORS"] is True


def test_direct_neon_url_keeps_server_side_cursors():
    config = database_from_url(f"  {DIRECT}  ")
    assert config["HOST"] == "ep-example.eu-central-1.aws.neon.tech"
    assert config["OPTIONS"]["sslmode"] == "require"
    assert config["OPTIONS"]["channel_binding"] == "require"
    assert config["CONN_MAX_AGE"] == NEON_CONN_MAX_AGE
    assert config["CONN_HEALTH_CHECKS"] is True
    assert config["DISABLE_SERVER_SIDE_CURSORS"] is False


def test_ssl_require_when_the_pooled_url_omits_sslmode():
    config = database_from_url(POOLED_WITHOUT_QUERY)
    assert "-pooler." in config["HOST"]
    assert config["OPTIONS"]["sslmode"] == "require"
    assert config["DISABLE_SERVER_SIDE_CURSORS"] is True


def test_database_from_url_rejects_a_blank_url():
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        database_from_url("   ")


def test_production_settings_use_the_neon_url():
    script = """
import json
import config.settings.prod as prod
database = prod.DATABASES["default"]
print(json.dumps({
    "HOST": database["HOST"],
    "sslmode": database["OPTIONS"]["sslmode"],
    "channel_binding": database["OPTIONS"]["channel_binding"],
    "CONN_MAX_AGE": database["CONN_MAX_AGE"],
    "CONN_HEALTH_CHECKS": database["CONN_HEALTH_CHECKS"],
    "DISABLE_SERVER_SIDE_CURSORS": database["DISABLE_SERVER_SIDE_CURSORS"],
}))
"""
    result = subprocess.run(
        [sys.executable, "-c", script],
        check=False,
        capture_output=True,
        text=True,
        cwd=API_ROOT,
        env={
            "PATH": os.environ.get("PATH", ""),
            "HOME": os.environ.get("HOME", ""),
            "PYTHONPATH": str(API_ROOT),
            "PYTHONDONTWRITEBYTECODE": "1",
            "DJANGO_SECRET_KEY": "x" * 40,
            "ALLOWED_HOSTS": "example.com",
            "DATABASE_URL": POOLED,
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
            "CSRF_TRUSTED_ORIGINS": "https://portal.example.test",
            "PORTAL_BASE_URL": "https://portal.example.test",
            "RESEND_API_KEY": "re_test_key",
            "DEFAULT_FROM_EMAIL": "website@example.com",
        },
    )
    assert result.returncode == 0, result.stderr
    database = json.loads(result.stdout)
    assert database == {
        "HOST": "ep-example-pooler.eu-central-1.aws.neon.tech",
        "sslmode": "require",
        "channel_binding": "require",
        "CONN_MAX_AGE": NEON_CONN_MAX_AGE,
        "CONN_HEALTH_CHECKS": True,
        "DISABLE_SERVER_SIDE_CURSORS": True,
    }
