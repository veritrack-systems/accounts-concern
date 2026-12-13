"""Middleware that treats the Django API as BFF-only.

When ``BFF_SHARED_SECRET`` is configured, every ``/api/`` request must carry a
matching ``X-BFF-Secret`` header. The Next.js server adds it; the browser never
has the value. Public Phase 1 endpoints keep working because the BFF sends the
header for them too.

RLS session context: on PostgreSQL the connection is told which user and client
scope applies, so row-level security policies can bind to it. The application
still filters every queryset; RLS is a second, database-level control.
"""

from __future__ import annotations

import hmac
import logging

from django.conf import settings
from django.db import connection
from django.http import HttpResponseForbidden, JsonResponse

from contact.security import client_ip

logger = logging.getLogger(__name__)


class AdminIpAllowlistMiddleware:
    """Phase 1 control: restrict the Django admin to configured IPs when set."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        allowed = settings.ADMIN_ALLOWED_IPS
        if allowed and request.path.startswith(f"/{settings.ADMIN_URL}"):
            if client_ip(request) not in allowed:
                return HttpResponseForbidden("Forbidden")
        return self.get_response(request)


# Paths that never require the BFF header: health, admin and static assets.
# The public enquiry endpoints are not exempt; the BFF adds the header for them.
_OPEN_PREFIXES = ("/health/", "/manage-internal/", "/static/")


class BffOriginMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        secret = getattr(settings, "BFF_SHARED_SECRET", "") or ""
        path = request.path
        is_api = path.startswith("/api/")
        is_open = any(path.startswith(prefix) for prefix in _OPEN_PREFIXES) or path == "/"

        if secret and is_api and not is_open:
            provided = request.headers.get("X-BFF-Secret", "")
            if not provided or not hmac.compare_digest(provided, secret):
                return JsonResponse(
                    {"status": "error", "detail": "This endpoint is served through the portal."},
                    status=403,
                )
        return self.get_response(request)


def set_rls_context(user, client_ids: list[str]) -> None:
    """Set the PostgreSQL session variables RLS policies read.

    Best-effort: if the setting fails (for example an unsupported driver), the
    application-level scoping still applies. RLS tests assert the policy itself.
    """
    if connection.vendor != "postgresql":
        return
    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT set_config('app.user_id', %s, true), "
                "set_config('app.client_ids', %s, true)",
                [str(user.pk) if user else "", ",".join(str(cid) for cid in client_ids)],
            )
    except Exception:  # pragma: no cover - defensive; app scoping is authoritative
        logger.warning("Could not set RLS session context", exc_info=True)
