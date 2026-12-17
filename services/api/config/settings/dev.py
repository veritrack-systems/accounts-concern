import os

from .base import *  # noqa: F403

# Refuse to serve this module from a deployed host. It enables DEBUG, relaxes
# the secure-cookie and TLS settings, and falls back to a public encryption key.
# When DJANGO_SETTINGS_MODULE was pointed here by mistake, the service ran with
# DEBUG=True until Django answered every request with HTTP 400, and real MFA
# enrollments were written under a key that every reader of this repo knows.
if os.environ.get("RENDER") or os.environ.get("RENDER_EXTERNAL_HOSTNAME"):
    raise RuntimeError(
        "config.settings.dev is running on Render. Set "
        "DJANGO_SETTINGS_MODULE=config.settings.prod on the service."
    )

DEBUG = True
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
SECURE_SSL_REDIRECT = False

# Development uses a stable, non-secret key so encrypted test rows survive a
# reload. Production refuses to boot without a real FIELD_ENCRYPTION_KEY.
FIELD_ENCRYPTION_KEY = FIELD_ENCRYPTION_KEY or "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="  # noqa: F405, E501

ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]

# The portal's BFF forwards the browser's Origin, and Django's CSRF check
# compares it against CSRF_TRUSTED_ORIGINS. Include the local site so sign-out
# and other unsafe portal calls work in development without extra setup.
# 3100 is the Playwright production server port; without it every write from
# the e2e run fails the origin check while the read-only pages still pass.
CSRF_TRUSTED_ORIGINS = CSRF_TRUSTED_ORIGINS or [  # noqa: F405
    "http://127.0.0.1:3000",
    "http://localhost:3000",
    "http://127.0.0.1:3100",
    "http://localhost:3100",
]
