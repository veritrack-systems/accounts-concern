import os
from pathlib import Path

from dotenv import load_dotenv

from config.checks import TURNSTILE_TEST_SECRET
from config.database import database_from_env
from config.firm import firm_name
from config.mail import email_settings_from_env

BASE_DIR = Path(__file__).resolve().parents[2]
REPO_ROOT = BASE_DIR.parents[1]

load_dotenv(REPO_ROOT / ".env")

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "dev-insecure-key")
DEBUG = False


def _allowed_hosts(env: dict[str, str]) -> list[str]:
    """Configured hosts, plus the hostname Render injects for this service.

    Render sets RENDER_EXTERNAL_HOSTNAME to the service's own public host. Adding
    it means a typo in ALLOWED_HOSTS cannot make the service answer every request
    with HTTP 400 while the deploy still reports success.
    """
    hosts = [
        host.strip()
        for host in env.get("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
        if host.strip()
    ]
    render_host = env.get("RENDER_EXTERNAL_HOSTNAME", "").strip()
    if render_host and render_host not in hosts:
        hosts.append(render_host)
    return hosts


ALLOWED_HOSTS: list[str] = _allowed_hosts(os.environ)

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "drf_spectacular",
    "accounts",
    "clients",
    "documents",
    "messaging",
    "tax",
    "audit",
    "tasks",
    "contact",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "clients.tenancy.RlsSessionMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "config.middleware.AdminIpAllowlistMiddleware",
    "config.middleware.BffOriginMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# PostgreSQL is mandatory in every environment. There is no SQLite fallback.
# Local development and CI use the Compose service in infra/docker-compose.dev.yml
# unless DATABASE_URL points somewhere else.
DATABASES = {"default": database_from_env(os.environ)}

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": 12},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    "django.contrib.auth.hashers.BCryptSHA256PasswordHasher",
]

LANGUAGE_CODE = "en-gb"
TIME_ZONE = "Africa/Accra"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Documents are capped at 25 MB (25 * 1024 * 1024) plus multipart overhead.
DOCUMENT_MAX_BYTES = 25 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = 30 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 2_621_440

# Sessions are server-side and expire 30 minutes after the last request.
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_NAME = "portal_sessionid"
SESSION_COOKIE_AGE = 30 * 60
SESSION_SAVE_EVERY_REQUEST = True
SESSION_EXPIRE_AT_BROWSER_CLOSE = True
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_NAME = "portal_csrftoken"
CSRF_COOKIE_HTTPONLY = True
CSRF_USE_SESSIONS = False
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
X_FRAME_OPTIONS = "DENY"
SECURE_HSTS_SECONDS = 63_072_000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True

ADMIN_URL = os.environ.get("ADMIN_URL", "manage-internal/")
if not ADMIN_URL.endswith("/"):
    ADMIN_URL = f"{ADMIN_URL}/"
ADMIN_ALLOWED_IPS = [
    ip.strip() for ip in os.environ.get("ADMIN_ALLOWED_IPS", "").split(",") if ip.strip()
]

REST_FRAMEWORK = {
    # Explicit: Django's session middleware alone does not authenticate DRF.
    # SessionAuthentication enforces CSRF on unsafe methods.
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PARSER_CLASSES": [
        "rest_framework.parsers.JSONParser",
        "rest_framework.parsers.MultiPartParser",
    ],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "config.exceptions.api_exception_handler",
    "DEFAULT_THROTTLE_RATES": {
        "login": "10/hour",
        "password_reset": "5/hour",
        "mfa": "10/hour",
    },
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Practice API",
    "DESCRIPTION": "Phase 2: secure client portal.",
    "VERSION": "0.2.0",
}

CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("CORS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",")
    if origin.strip()
]

# The Django API is called by the Next.js BFF, never by the browser. Portal
# API routes require this header when it is configured; production refuses to
# boot without it. The public enquiry endpoints also use it to trust the
# forwarded client IP.
BFF_SHARED_SECRET = os.environ.get("BFF_SHARED_SECRET", "")

# Public site origin used only to build links in portal email.
PORTAL_BASE_URL = os.environ.get("PORTAL_BASE_URL", "http://127.0.0.1:3000").rstrip("/")

# Email. Production sends through Resend's HTTP API; development defaults to
# the console backend so no mail leaves the machine.
EMAIL_BACKEND = (
    os.environ.get("EMAIL_BACKEND", "").strip()
    or "django.core.mail.backends.console.EmailBackend"
)
_email = email_settings_from_env(os.environ)
DEFAULT_FROM_EMAIL = _email["DEFAULT_FROM_EMAIL"]
RESEND_API_KEY = _email["RESEND_API_KEY"]
RESEND_BASE_URL = _email["RESEND_BASE_URL"]
RESEND_TIMEOUT = _email["RESEND_TIMEOUT"]
TURNSTILE_SECRET_KEY = os.environ.get("TURNSTILE_SECRET_KEY", TURNSTILE_TEST_SECRET)
ENQUIRY_RATE_LIMIT = 5
ENQUIRY_RATE_WINDOW_SECONDS = 3600

# --- Portal security parameters -------------------------------------------------

# Lockout after five consecutive failures, for 15 minutes.
LOGIN_MAX_FAILURES = 5
LOGIN_LOCKOUT_SECONDS = 15 * 60
# Email verification and password reset tokens are single use and expire.
ACCOUNT_TOKEN_TTL_SECONDS = 60 * 60 * 24
# TOTP accepts one adjacent 30-second step on either side for clock drift.
TOTP_VALID_WINDOW = 1
TOTP_ISSUER = firm_name()
RECOVERY_CODE_COUNT = 10

# Environment-supplied, rotatable key for application-level envelope
# encryption (TOTP secrets, identity numbers, document data keys). Accepts a
# comma-separated MultiFernet list so a key can be rotated without downtime.
FIELD_ENCRYPTION_KEY = os.environ.get("FIELD_ENCRYPTION_KEY", "")

# Private object storage. R2/S3 when configured; a private local directory for
# development and tests. Production refuses to boot without the R2 values.
R2_BUCKET = os.environ.get("R2_BUCKET", "")
R2_ENDPOINT_URL = os.environ.get("R2_ENDPOINT_URL", "")
R2_ACCESS_KEY_ID = os.environ.get("R2_ACCESS_KEY_ID", "")
R2_SECRET_ACCESS_KEY = os.environ.get("R2_SECRET_ACCESS_KEY", "")
R2_REGION = os.environ.get("R2_REGION", "auto")
DOCUMENT_SIGNED_URL_TTL = 5 * 60
PRIVATE_MEDIA_ROOT = BASE_DIR / ".private-media"

# Passkey relying party. Must be the site's registrable domain in production.
WEBAUTHN_RP_ID = os.environ.get("WEBAUTHN_RP_ID", "localhost")
WEBAUTHN_RP_NAME = os.environ.get("WEBAUTHN_RP_NAME") or firm_name()
WEBAUTHN_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "WEBAUTHN_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if origin.strip()
]

CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "practice-api",
    }
}
