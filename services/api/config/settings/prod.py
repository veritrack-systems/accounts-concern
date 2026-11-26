import os

from config.checks import assert_production_settings
from config.mail import SMTP_BACKEND

from .base import *  # noqa: F403

assert_production_settings(os.environ)

DEBUG = False
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_SSL_REDIRECT = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
EMAIL_BACKEND = os.environ.get("EMAIL_BACKEND", "").strip() or SMTP_BACKEND
