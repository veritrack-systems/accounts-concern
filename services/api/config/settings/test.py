"""Test settings. PostgreSQL is mandatory, like every other environment."""

import os

from .base import *  # noqa: F403
from .base import DATABASES as _BASE_DATABASES

DEBUG = False
SECRET_KEY = "test-secret-key-not-for-production-use"
ALLOWED_HOSTS = ["testserver", "localhost", "127.0.0.1"]
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
]
SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False

# The test database name is controlled by pytest-django (test_<NAME>).
# DATABASE_URL selects host and credentials; never point this at production.
DATABASE_URL = os.environ.get("TEST_DATABASE_URL") or os.environ.get("DATABASE_URL") or ""
if DATABASE_URL:
    from config.database import database_from_url

    DATABASES = {**_BASE_DATABASES, "default": database_from_url(DATABASE_URL, ssl_require=False)}

# A fixed, non-secret test key. Tests that need a real MultiFernet rotation
# set their own value with ``override_settings``.
FIELD_ENCRYPTION_KEY = "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE="
# Tests exercise the BFF header separately. Keeping it empty lets the
# Django test client reach views directly, matching Phase 1 tests.
BFF_SHARED_SECRET = ""
WEBAUTHN_RP_ID = "localhost"
WEBAUTHN_ORIGINS = ["http://testserver", "http://localhost:3000"]
PORTAL_BASE_URL = "http://testserver"

# In-memory storage stands in for R2. Tests that exercise the S3 code path mock
# boto3; no real bucket is used.
DOCUMENT_STORAGE_BACKEND = "documents.storage.InMemoryObjectStore"
PRIVATE_MEDIA_ROOT = None

# Use a real cache-free throttle setting that is easy to reason about in tests.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "practice-api-tests",
    }
}
