"""Production database configuration for a Neon connection string."""

from typing import Any
from urllib.parse import urlsplit

import dj_database_url

# Neon suspends an idle compute after 5 minutes. Drop connections before that,
# and health-check a reused one so a connection closed during suspend is replaced.
NEON_CONN_MAX_AGE = 300


def uses_pgbouncer(url: str) -> bool:
    """True when the host is Neon's pooled endpoint (PgBouncer, transaction mode)."""
    hostname = urlsplit(url.strip()).hostname or ""
    return "-pooler." in hostname


def database_from_url(url: str) -> dict[str, Any]:
    """Build Django's default database entry from a Neon URL.

    ``ssl_require`` sets ``sslmode=require``. Other query parameters, including
    ``channel_binding``, are passed through to the driver. A pooled host disables
    server-side cursors, which PgBouncer transaction pooling cannot serve.
    """
    cleaned = url.strip()
    if not cleaned:
        raise RuntimeError("Set DATABASE_URL in production.")
    return dj_database_url.parse(
        cleaned,
        conn_max_age=NEON_CONN_MAX_AGE,
        conn_health_checks=True,
        disable_server_side_cursors=uses_pgbouncer(cleaned),
        ssl_require=True,
    )
