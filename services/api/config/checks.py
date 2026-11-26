"""Production configuration checks. Kept pure so tests can call them without reloading Django."""

from collections.abc import Mapping

from config.mail import assert_production_email

TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA"


def assert_production_settings(env: Mapping[str, str]) -> None:
    secret_key = env.get("DJANGO_SECRET_KEY", "").strip()
    if len(secret_key) < 32:
        raise RuntimeError("Set DJANGO_SECRET_KEY to a long random value in production.")
    if not env.get("ALLOWED_HOSTS", "").strip():
        raise RuntimeError("Set ALLOWED_HOSTS in production.")
    if not env.get("DATABASE_URL", "").strip():
        raise RuntimeError("Set DATABASE_URL in production.")
    turnstile = env.get("TURNSTILE_SECRET_KEY", "").strip()
    if turnstile in {"", TURNSTILE_TEST_SECRET}:
        raise RuntimeError("Set a real TURNSTILE_SECRET_KEY in production.")
    admin_url = env.get("ADMIN_URL", "manage-internal/").strip("/")
    if admin_url == "admin":
        raise RuntimeError("ADMIN_URL must not be the default admin path.")
    assert_production_email(env)
