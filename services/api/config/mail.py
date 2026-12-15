"""Resend email configuration.

Email is delivered through Resend's HTTP API, not SMTP. Production boot
(``assert_production_email``) refuses to start without a Resend API key and a
verified sender address, so the site never accepts an enquiry it cannot
deliver. Local development defaults to Django's console backend.
"""

import math
from collections.abc import Mapping

RESEND_BACKEND = "config.email_backends.ResendEmailBackend"
RESEND_DEFAULT_BASE_URL = "https://api.resend.com"
RESEND_DEFAULT_TIMEOUT = 10.0

_PLACEHOLDER_FROM = {"website@localhost", "webmaster@localhost"}
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "0.0.0.0"}


def _text(env: Mapping[str, str], name: str) -> str:
    return env.get(name, "")


def _timeout(raw: str) -> float | None:
    try:
        timeout = float(raw.strip())
    except ValueError:
        return None
    if not math.isfinite(timeout) or timeout < 1 or timeout > 60:
        return None
    return timeout


def email_settings_from_env(env: Mapping[str, str]) -> dict[str, object]:
    """Resend settings. Invalid or missing values fall back to safe defaults."""
    from_email = _text(env, "DEFAULT_FROM_EMAIL").strip() or "website@localhost"
    timeout = _timeout(_text(env, "RESEND_TIMEOUT"))
    base_url = _text(env, "RESEND_BASE_URL").strip() or RESEND_DEFAULT_BASE_URL
    return {
        "DEFAULT_FROM_EMAIL": from_email,
        "RESEND_API_KEY": _text(env, "RESEND_API_KEY").strip(),
        "RESEND_BASE_URL": base_url.rstrip("/"),
        "RESEND_TIMEOUT": RESEND_DEFAULT_TIMEOUT if timeout is None else timeout,
    }


def _require_from_address(raw: str) -> None:
    address = raw.strip()
    if address.lower() in {""} | _PLACEHOLDER_FROM:
        raise RuntimeError("Set DEFAULT_FROM_EMAIL to a verified sender address in production.")
    if address.count("@") != 1 or any(character.isspace() for character in address):
        raise RuntimeError("DEFAULT_FROM_EMAIL must be an email address.")
    local, _, domain = address.partition("@")
    if not local or "." not in domain or domain.lower() in _LOCAL_HOSTS:
        raise RuntimeError("Set DEFAULT_FROM_EMAIL to a verified sender address in production.")


def assert_production_email(env: Mapping[str, str]) -> None:
    """Production email requirements: a Resend key and a verified sender."""
    _require_from_address(_text(env, "DEFAULT_FROM_EMAIL"))

    if not _text(env, "RESEND_API_KEY").strip():
        raise RuntimeError(
            "Set RESEND_API_KEY in production. Create it in the Resend dashboard."
        )

    base_url = _text(env, "RESEND_BASE_URL").strip() or RESEND_DEFAULT_BASE_URL
    if not base_url.startswith("https://"):
        raise RuntimeError("RESEND_BASE_URL must use https.")

    timeout_raw = _text(env, "RESEND_TIMEOUT").strip()
    if timeout_raw and _timeout(timeout_raw) is None:
        raise RuntimeError("RESEND_TIMEOUT must be a number of seconds from 1 to 60.")
