from .base import *  # noqa: F403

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
CSRF_TRUSTED_ORIGINS = CSRF_TRUSTED_ORIGINS or [  # noqa: F405
    "http://127.0.0.1:3000",
    "http://localhost:3000",
]
