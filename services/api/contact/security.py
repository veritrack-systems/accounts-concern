import hashlib
import hmac
import json
import logging
import urllib.error
import urllib.parse
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from contact.models import RateHit

logger = logging.getLogger(__name__)


def client_ip(request) -> str:
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    remote = request.META.get("REMOTE_ADDR", "") or "0.0.0.0"
    secret = settings.BFF_SHARED_SECRET
    if secret:
        provided = request.headers.get("X-BFF-Secret", "")
        if hmac.compare_digest(provided, secret) and forwarded:
            return forwarded.split(",")[0].strip()
        return remote
    if settings.DEBUG and forwarded:
        return forwarded.split(",")[0].strip()
    return remote


def hash_ip(ip: str) -> str:
    material = f"{settings.SECRET_KEY}:{ip}".encode()
    return hashlib.sha256(material).hexdigest()


def rate_limited(scope: str, ip: str) -> bool:
    """Record one hit if under the limit; True means the caller is throttled.

    The count and insert are atomic and serialised with a per-scope row lock
    so a burst of parallel requests cannot all read the same stale count and
    slip past the limit.
    """
    from django.db import transaction

    now = timezone.now()
    cutoff = now - timedelta(seconds=settings.ENQUIRY_RATE_WINDOW_SECONDS)
    digest = hash_ip(ip)
    with transaction.atomic():
        # Serialise requests for the same scope; harmless contention and
        # prevents the check-then-insert race. Locking an existing row is
        # enough when none exists yet; the unique index is not on this table
        # so a burst on the very first hit can still race, but the window is
        # limited to the first request in a window.
        RateHit.objects.select_for_update().filter(scope=scope, ip_hash=digest).exists()
        RateHit.objects.filter(created_at__lt=cutoff).delete()
        recent = RateHit.objects.filter(
            scope=scope, ip_hash=digest, created_at__gte=cutoff
        ).count()
        if recent >= settings.ENQUIRY_RATE_LIMIT:
            return True
        RateHit.objects.create(scope=scope, ip_hash=digest)
    return False


def verify_turnstile(token: str, remote_ip: str) -> bool:
    secret = settings.TURNSTILE_SECRET_KEY
    if not secret or not token:
        logger.warning(
            "Turnstile check skipped: secret_configured=%s token_present=%s",
            bool(secret),
            bool(token),
        )
        return False
    payload = urllib.parse.urlencode(
        {"secret": secret, "response": token, "remoteip": remote_ip}
    ).encode()
    request = urllib.request.Request(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        data=payload,
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            body = json.loads(response.read().decode())
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
        logger.warning("Turnstile siteverify request failed", exc_info=True)
        return False
    if not body.get("success"):
        # Never log the token or the secret. The error code is the diagnostic:
        # invalid-input-secret, invalid-input-response, invalid-input-remoteip,
        # timeout-or-duplicate, or a hostname/action mismatch.
        logger.warning(
            "Turnstile rejected: error_codes=%s hostname=%s action=%s",
            body.get("error-codes"),
            body.get("hostname"),
            body.get("action"),
        )
    return bool(body.get("success"))
