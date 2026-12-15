import os

from config.checks import assert_production_settings
from config.database import database_from_url
from config.mail import SMTP_BACKEND

from .base import *  # noqa: F403
from .base import DATABASES as _BASE_DATABASES

assert_production_settings(os.environ)

DEBUG = False
# New dict so this does not mutate the local/test database settings object.
DATABASES = {
    **_BASE_DATABASES,
    "default": database_from_url(os.environ["DATABASE_URL"]),
}
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_SSL_REDIRECT = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
EMAIL_BACKEND = os.environ.get("EMAIL_BACKEND", "").strip() or SMTP_BACKEND

# The portal BFF must authenticate to Django in production. Without this the
# API is reachable by anything that can obtain a session cookie.
if not BFF_SHARED_SECRET:  # noqa: F405
    raise RuntimeError("Set BFF_SHARED_SECRET in production.")
