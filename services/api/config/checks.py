"""Production configuration checks. Kept pure so tests can call them without reloading Django."""

import base64
import binascii
import re
from collections.abc import Mapping

from config.mail import assert_production_email

TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA"

# The key config/settings/dev.py falls back to. It is published in this repo, so
# ciphertext written under it is effectively public. Production must never use it.
DEV_FALLBACK_ENCRYPTION_KEY = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="

# A Django host entry: an optional leading dot for a wildcard subdomain, then
# labels of letters, digits and hyphens. No scheme, port, path or whitespace.
_LABEL = r"[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?"
_HOST_ENTRY = re.compile(rf"^\.?{_LABEL}(\.{_LABEL})*$")


def _assert_allowed_hosts(env: Mapping[str, str]) -> None:
    """Reject host entries Django would refuse at request time.

    A malformed value passes the "is it set?" test and then answers every
    request with HTTP 400, which looks like a healthy deploy. Failing boot
    with the offending entry is easier to diagnose.
    """
    raw = env.get("ALLOWED_HOSTS", "").strip()
    if not raw:
        raise RuntimeError("Set ALLOWED_HOSTS in production.")

    for entry in raw.split(","):
        host = entry.strip()
        if not host:
            raise RuntimeError(
                "ALLOWED_HOSTS has an empty entry. Remove extra commas."
            )
        if "://" in host:
            raise RuntimeError(
                f"ALLOWED_HOSTS must not include a scheme (got {host!r}). "
                "Use the bare hostname, for example accounts-concern.onrender.com."
            )
        if "/" in host:
            raise RuntimeError(
                f"ALLOWED_HOSTS must not include a path or trailing slash (got {host!r})."
            )
        if ":" in host:
            raise RuntimeError(
                f"ALLOWED_HOSTS must not include a port (got {host!r})."
            )
        if any(character.isspace() for character in host):
            raise RuntimeError(
                f"ALLOWED_HOSTS must not contain spaces (got {host!r})."
            )
        if not _HOST_ENTRY.match(host):
            raise RuntimeError(
                f"ALLOWED_HOSTS entry {host!r} is not a valid hostname."
            )



def _assert_encryption_key(env: Mapping[str, str]) -> None:
    raw = env.get("FIELD_ENCRYPTION_KEY", "").strip()
    if not raw:
        raise RuntimeError(
            "Set FIELD_ENCRYPTION_KEY in production. "
            "Generate it with: python -c \"import base64, os; "
            'print(base64.urlsafe_b64encode(os.urandom(32)).decode())"'
        )
    for part in raw.split(","):
        part = part.strip()
        if not part:
            continue
        if part == DEV_FALLBACK_ENCRYPTION_KEY:
            raise RuntimeError(
                "FIELD_ENCRYPTION_KEY is the development fallback key, which is "
                "published in this repository. Generate a real one with: "
                "python -c \"import base64, os; "
                'print(base64.urlsafe_b64encode(os.urandom(32)).decode())"'
            )
        try:
            decoded = base64.urlsafe_b64decode(part.encode())
        except (binascii.Error, ValueError) as error:
            raise RuntimeError("FIELD_ENCRYPTION_KEY is not valid URL-safe base64.") from error
        if len(decoded) != 32:
            raise RuntimeError("Each FIELD_ENCRYPTION_KEY must decode to 32 bytes.")


def _assert_storage(env: Mapping[str, str]) -> None:
    required = (
        "R2_BUCKET",
        "R2_ENDPOINT_URL",
        "R2_ACCESS_KEY_ID",
        "R2_SECRET_ACCESS_KEY",
    )
    missing = [name for name in required if not env.get(name, "").strip()]
    if missing:
        raise RuntimeError(
            "Private document storage is not configured in production. Missing: "
            + ", ".join(missing)
        )
    endpoint = env.get("R2_ENDPOINT_URL", "").strip()
    if not endpoint.startswith("https://"):
        raise RuntimeError("R2_ENDPOINT_URL must use https.")


def _assert_passkeys(env: Mapping[str, str]) -> None:
    rp_id = env.get("WEBAUTHN_RP_ID", "").strip()
    if not rp_id:
        raise RuntimeError("Set WEBAUTHN_RP_ID to the portal's registrable domain.")
    origins = [
        origin.strip()
        for origin in env.get("WEBAUTHN_ORIGINS", "").split(",")
        if origin.strip()
    ]
    if not origins:
        raise RuntimeError("Set WEBAUTHN_ORIGINS to the portal's HTTPS origin.")
    for origin in origins:
        if not origin.startswith("https://") and not origin.startswith("http://localhost"):
            raise RuntimeError("WEBAUTHN_ORIGINS must be HTTPS origins.")


def _assert_portal_base_url(env: Mapping[str, str]) -> None:
    """Every invite, reset and verification email builds its link from this.

    Unset, it silently falls back to http://127.0.0.1:3000, so recipients get a
    link pointing at their own machine. That looks like a broken email, not a
    misconfiguration, so it fails boot instead.
    """
    raw = env.get("PORTAL_BASE_URL", "").strip()
    if not raw:
        raise RuntimeError(
            "Set PORTAL_BASE_URL to the public portal origin, for example "
            "https://www.example.com. Invite and reset emails are built from it."
        )
    if not raw.startswith("https://"):
        raise RuntimeError("PORTAL_BASE_URL must use https.")
    if raw.endswith("/"):
        raise RuntimeError("PORTAL_BASE_URL must not end with a slash.")
    if "127.0.0.1" in raw or "localhost" in raw:
        raise RuntimeError("PORTAL_BASE_URL must be the public origin, not localhost.")


def assert_production_settings(env: Mapping[str, str]) -> None:
    secret_key = env.get("DJANGO_SECRET_KEY", "").strip()
    if len(secret_key) < 32:
        raise RuntimeError("Set DJANGO_SECRET_KEY to a long random value in production.")
    if not env.get("ALLOWED_HOSTS", "").strip():
        raise RuntimeError("Set ALLOWED_HOSTS in production.")
    _assert_allowed_hosts(env)
    if not env.get("DATABASE_URL", "").strip():
        raise RuntimeError("Set DATABASE_URL in production.")
    turnstile = env.get("TURNSTILE_SECRET_KEY", "").strip()
    if turnstile in {"", TURNSTILE_TEST_SECRET}:
        raise RuntimeError("Set a real TURNSTILE_SECRET_KEY in production.")
    admin_url = env.get("ADMIN_URL", "manage-internal/").strip("/")
    if admin_url == "admin":
        raise RuntimeError("ADMIN_URL must not be the default admin path.")
    if not env.get("BFF_SHARED_SECRET", "").strip():
        raise RuntimeError("Set BFF_SHARED_SECRET in production.")
    _assert_encryption_key(env)
    _assert_storage(env)
    _assert_passkeys(env)
    _assert_portal_base_url(env)
    assert_production_email(env)
