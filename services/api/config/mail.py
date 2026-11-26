"""SMTP settings read from the environment.

Production boot (`assert_production_email`) refuses a configuration that would
store an enquiry and then fail while Django's SMTP backend talks to localhost.
The values applied in `config.settings.base` use Django's own defaults when a
variable is unset, so local development can keep the console backend.
"""

import math
from collections.abc import Mapping

SMTP_BACKEND = "django.core.mail.backends.smtp.EmailBackend"

_TRUE = {"1", "true", "yes", "on"}
_FALSE = {"0", "false", "no", "off"}
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", "0.0.0.0"}
_PLACEHOLDER_FROM = {"website@localhost", "webmaster@localhost"}


def _text(env: Mapping[str, str], name: str) -> str:
    return env.get(name, "")


def _bool_state(raw: str) -> str:
    value = raw.strip().lower()
    if value == "":
        return "unset"
    if value in _TRUE:
        return "true"
    if value in _FALSE:
        return "false"
    return "invalid"


def _port(raw: str) -> int | None:
    try:
        port = int(raw.strip())
    except ValueError:
        return None
    if 1 <= port <= 65535:
        return port
    return None


def _timeout(raw: str) -> float | None:
    try:
        timeout = float(raw.strip())
    except ValueError:
        return None
    if not math.isfinite(timeout) or timeout < 1 or timeout > 60:
        return None
    return timeout


def email_settings_from_env(env: Mapping[str, str]) -> dict[str, object]:
    """Django EMAIL_* values. Invalid or missing keys fall back to Django defaults."""
    host = _text(env, "EMAIL_HOST").strip() or "localhost"
    port = _port(_text(env, "EMAIL_PORT"))
    timeout = _timeout(_text(env, "EMAIL_TIMEOUT"))
    from_email = _text(env, "DEFAULT_FROM_EMAIL").strip() or "website@localhost"
    return {
        "EMAIL_HOST": host,
        "EMAIL_PORT": 25 if port is None else port,
        "EMAIL_HOST_USER": _text(env, "EMAIL_HOST_USER").strip(),
        "EMAIL_HOST_PASSWORD": _text(env, "EMAIL_HOST_PASSWORD"),
        "EMAIL_USE_TLS": _bool_state(_text(env, "EMAIL_USE_TLS")) == "true",
        "EMAIL_USE_SSL": _bool_state(_text(env, "EMAIL_USE_SSL")) == "true",
        "EMAIL_TIMEOUT": timeout,
        "DEFAULT_FROM_EMAIL": from_email,
    }


def _using_smtp(env: Mapping[str, str]) -> bool:
    backend = _text(env, "EMAIL_BACKEND").strip()
    return backend in {"", SMTP_BACKEND}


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
    _require_from_address(_text(env, "DEFAULT_FROM_EMAIL"))
    if not _using_smtp(env):
        return

    host = _text(env, "EMAIL_HOST").strip()
    if host.lower() in {""} | _LOCAL_HOSTS:
        raise RuntimeError(
            "Set EMAIL_HOST to the SMTP server in production. "
            "The default localhost does not accept mail."
        )
    if "://" in host or "/" in host or " " in host or ":" in host:
        raise RuntimeError("EMAIL_HOST must be a hostname. Put the port in EMAIL_PORT.")

    port_raw = _text(env, "EMAIL_PORT").strip()
    if not port_raw:
        raise RuntimeError("Set EMAIL_PORT in production (587 with TLS, or 465 with SSL).")
    port = _port(port_raw)
    if port is None:
        raise RuntimeError("EMAIL_PORT must be an integer from 1 to 65535.")

    if _text(env, "EMAIL_HOST_USER").strip() == "":
        raise RuntimeError("Set EMAIL_HOST_USER in production.")
    if _text(env, "EMAIL_HOST_PASSWORD").strip() == "":
        raise RuntimeError("Set EMAIL_HOST_PASSWORD in production.")

    tls = _bool_state(_text(env, "EMAIL_USE_TLS"))
    ssl = _bool_state(_text(env, "EMAIL_USE_SSL"))
    if tls == "invalid":
        raise RuntimeError("EMAIL_USE_TLS must be true or false.")
    if ssl == "invalid":
        raise RuntimeError("EMAIL_USE_SSL must be true or false.")
    tls_on = tls == "true"
    ssl_on = ssl == "true"
    if tls_on and ssl_on:
        raise RuntimeError("Set only one of EMAIL_USE_TLS or EMAIL_USE_SSL.")
    if not tls_on and not ssl_on:
        raise RuntimeError(
            "Set EMAIL_USE_TLS=true (port 587) or EMAIL_USE_SSL=true (port 465) in production."
        )
    if tls_on and port == 465:
        raise RuntimeError("Port 465 uses EMAIL_USE_SSL, not EMAIL_USE_TLS.")
    if ssl_on and port == 587:
        raise RuntimeError("Port 587 uses EMAIL_USE_TLS, not EMAIL_USE_SSL.")

    timeout_raw = _text(env, "EMAIL_TIMEOUT").strip()
    if not timeout_raw:
        raise RuntimeError("Set EMAIL_TIMEOUT in production, in seconds (for example 10).")
    if _timeout(timeout_raw) is None:
        raise RuntimeError("EMAIL_TIMEOUT must be a number of seconds from 1 to 60.")
