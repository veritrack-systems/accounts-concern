import hashlib
import hmac
import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import timedelta

from django.conf import settings
from django.utils import timezone

from contact.models import RateHit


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
    now = timezone.now()
    cutoff = now - timedelta(seconds=settings.ENQUIRY_RATE_WINDOW_SECONDS)
    digest = hash_ip(ip)
    RateHit.objects.filter(created_at__lt=cutoff).delete()
    recent = RateHit.objects.filter(scope=scope, ip_hash=digest, created_at__gte=cutoff).count()
    if recent >= settings.ENQUIRY_RATE_LIMIT:
        return True
    RateHit.objects.create(scope=scope, ip_hash=digest)
    return False


def verify_turnstile(token: str, remote_ip: str) -> bool:
    secret = settings.TURNSTILE_SECRET_KEY
    if not secret or not token:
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
        return False
    return bool(body.get("success"))
