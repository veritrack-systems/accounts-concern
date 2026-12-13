"""Database configuration.

PostgreSQL is mandatory in every environment: local development, tests, CI,
staging and production. There is no SQLite fallback. The local default points
at the Docker Compose service in ``infra/docker-compose.dev.yml``.
"""

from typing import Any
from urllib.parse import urlsplit

import dj_database_url

# Neon suspends an idle compute after 5 minutes. Drop connections before that,
# and health-check a reused one so a connection closed during suspend is replaced.
NEON_CONN_MAX_AGE = 300

# Docker Compose service default. Not a production secret.
LOCAL_DATABASE_URL = "postgresql://accounts:localdev@127.0.0.1:5432/accounts"


def uses_pgbouncer(url: str) -> bool:
    """True when the host is Neon's pooled endpoint (PgBouncer, transaction mode)."""
    hostname = urlsplit(url.strip()).hostname or ""
    return "-pooler." in hostname


def _require_postgres(url: str) -> str:
    cleaned = url.strip()
    if not cleaned:
        raise RuntimeError(
            "Set DATABASE_URL to a PostgreSQL connection string. "
            "PostgreSQL is required in every environment; SQLite is not supported."
        )
    scheme = urlsplit(cleaned).scheme.lower()
    if not scheme.startswith("postgres"):
        raise RuntimeError(
            f"DATABASE_URL must use PostgreSQL (got scheme {scheme!r}). "
            "SQLite is not supported in this project."
        )
    if not (urlsplit(cleaned).hostname or ""):
        raise RuntimeError("DATABASE_URL must include a host.")
    return cleaned


def is_local_host(url: str) -> bool:
    host = (urlsplit(url.strip()).hostname or "").lower()
    return host in {"localhost", "127.0.0.1", "::1", "db"} or host.endswith(".local")


def database_from_url(url: str, *, ssl_require: bool | None = None) -> dict[str, Any]:
    """Build Django's default database entry from a connection string.

    Neon and any remote host gets ``sslmode=require``; the local Compose service
    does not speak TLS, so a local host leaves SSL off. Other query parameters,
    including ``channel_binding``, are passed through. A pooled host disables
    server-side cursors, which PgBouncer transaction pooling cannot serve.
    """
    cleaned = _require_postgres(url)
    if ssl_require is None:
        ssl_require = not is_local_host(cleaned)
    return dj_database_url.parse(
        cleaned,
        conn_max_age=NEON_CONN_MAX_AGE,
        conn_health_checks=True,
        disable_server_side_cursors=uses_pgbouncer(cleaned),
        ssl_require=ssl_require,
    )


def database_from_env(env) -> dict[str, Any]:
    """Local/test settings: the configured URL, or the local Compose default."""
    url = env.get("DATABASE_URL", "").strip() or LOCAL_DATABASE_URL
    return database_from_url(url, ssl_require=False)

