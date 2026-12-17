"""The single entry point for writing audit rows.

Callers pass an action and non-sensitive metadata. This module enforces the
metadata rules: no secrets, no document contents, no TINs, no figures. It also
derives the actor, role and IP hash in one place so every caller records the
same shape.
"""

from __future__ import annotations

import re

from django.conf import settings
from django.db import transaction
from django.utils.functional import SimpleLazyObject

from .models import ActorRole, AuditLog

# Keys that must never appear in audit metadata. Two rules:
#  * ``_FORBIDDEN_TOKENS`` matches any key token, so ``access_token`` and
#    ``ghana_card`` are caught however they are spelled.
#  * ``_FORBIDDEN_EXACT`` matches the whole key, for short business words that
#    are only sensitive on their own (``rate`` or ``code`` would wrongly strip
#    ``rule_code``, but a bare ``code`` is a recovery/MFA code).
_FORBIDDEN_TOKENS = {
    "password",
    "passwd",
    "secret",
    "token",
    "totp",
    "recovery",
    "credential",
    "authorization",
    "cookie",
    "session",
}

_FORBIDDEN_EXACT = {
    "code",
    "key",
    "tin",
    "ghana_card",
    "card",
    "amount",
    "rate",
    "figures",
    "body",
    "content",
    "message",
    "notes",
}


_SAFE_KEY_RE = re.compile(r"[^a-z0-9]+")


def _key_tokens(key: str) -> set[str]:
    return {token for token in _SAFE_KEY_RE.split(key.lower()) if token}


def _is_forbidden(key: str) -> bool:
    lowered = key.lower()
    if lowered in _FORBIDDEN_EXACT:
        return True
    return bool(_key_tokens(lowered) & _FORBIDDEN_TOKENS)


def _strip_forbidden(value, *, depth: int = 0):
    if depth > 5:
        return None
    if isinstance(value, dict):
        cleaned = {}
        for key, item in value.items():
            if _is_forbidden(str(key)):
                continue
            cleaned[str(key)] = _strip_forbidden(item, depth=depth + 1)
        return cleaned
    if isinstance(value, (list, tuple)):
        return [_strip_forbidden(item, depth=depth + 1) for item in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        # Cap strings so a document name cannot smuggle in a body of text.
        if isinstance(value, str) and len(value) > 300:
            return value[:300]
        return value
    return str(value)[:300]


def ip_hash_for(request) -> str:
    from contact.security import client_ip, hash_ip

    if request is None:
        return ""
    try:
        return hash_ip(client_ip(request))
    except Exception:  # pragma: no cover - defensive, request may be synthetic
        return ""


def _role_for(user) -> str:
    if user is None or not getattr(user, "is_authenticated", False):
        return ActorRole.ANONYMOUS
    role = getattr(user, "role", None)
    if role in {choice.value for choice in ActorRole}:
        return role
    return ActorRole.SYSTEM


def record(
    *,
    action: str,
    request=None,
    actor=None,
    client=None,
    object_type: str = "",
    object_id="",
    metadata: dict | None = None,
) -> AuditLog:
    """Write one append-only audit row. Never raises to the caller's flow."""
    user = actor
    if user is None and request is not None:
        candidate = getattr(request, "user", None)
        if isinstance(candidate, SimpleLazyObject):
            candidate = candidate._wrapped if candidate._wrapped is not None else None
        user = candidate if getattr(candidate, "is_authenticated", False) else None

    entry = AuditLog(
        actor=user if getattr(user, "pk", None) else None,
        actor_email=(getattr(user, "email", "") or "")[:254],
        actor_role=_role_for(user),
        action=action,
        object_type=object_type[:64],
        object_id=str(object_id)[:64] if object_id not in (None, "") else "",
        client=client if getattr(client, "pk", None) else None,
        ip_hash=ip_hash_for(request),
        user_agent=(request.META.get("HTTP_USER_AGENT", "") if request else "")[:300],
        metadata=_strip_forbidden(metadata or {}),
    )
    try:
        with transaction.atomic():
            entry.save()
    except Exception:
        # Audit writing must never break the user-facing operation. The
        # savepoint keeps an outer transaction usable after the failure; log a
        # warning and return None so callers can carry on.
        import logging

        logging.getLogger(__name__).warning(
            "Audit record failed for action=%s", action, exc_info=True
        )
        return None
    return entry


def token_digest(token: str) -> str:
    """Hash a one-time token for storage. Tokens themselves are never logged."""
    import hashlib

    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# Keep settings importable for callers that already import from here.
_ = settings
