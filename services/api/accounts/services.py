"""Identity services: invites, one-time tokens, lockout, MFA, passkeys, mail.

Everything here is deliberately small and testable without a live SMTP server,
R2 bucket, or browser. The public entry points are used by the API views.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from datetime import timedelta
from urllib.parse import quote

import pyotp
from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.db import transaction
from django.utils import timezone

from audit.models import AuditAction
from audit.services import record, token_digest

from .models import AccountToken, Passkey, RecoveryCode, Role, User

# --- one-time tokens -----------------------------------------------------------


def issue_token(user: User, kind: str, *, created_by: User | None = None) -> str:
    """Create a single-use token and return the raw value exactly once.

    Any earlier unused token of the same kind is consumed so only the newest
    invitation or reset link works.
    """
    AccountToken.objects.filter(user=user, kind=kind, used_at__isnull=True).update(
        used_at=timezone.now()
    )
    raw = secrets.token_urlsafe(32)
    AccountToken.objects.create(
        user=user,
        kind=kind,
        token_hash=token_digest(raw),
        expires_at=timezone.now() + timedelta(seconds=settings.ACCOUNT_TOKEN_TTL_SECONDS),
        created_by=created_by,
    )
    return raw


def consume_token(raw: str, kind: str) -> AccountToken | None:
    if not raw:
        return None
    digest = token_digest(raw)
    with transaction.atomic():
        entry = (
            AccountToken.objects.select_for_update()
            .filter(token_hash=digest, kind=kind)
            .first()
        )
        if entry is None or entry.used_at is not None:
            return None
        if entry.expires_at <= timezone.now():
            return None
        entry.used_at = timezone.now()
        entry.save(update_fields=["used_at"])
    return entry


def peek_token(raw: str, kind: str) -> AccountToken | None:
    if not raw:
        return None
    entry = AccountToken.objects.filter(token_hash=token_digest(raw), kind=kind).first()
    if entry is None or not entry.is_valid:
        return None
    return entry


# --- mail ----------------------------------------------------------------------


def _send(subject: str, text_body: str, to: list[str], *, html_body: str | None = None) -> None:
    message = EmailMultiAlternatives(
        subject=subject,
        body=text_body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=to,
    )
    if html_body:
        message.attach_alternative(html_body, "text/html")
    message.send(fail_silently=False)


def _link(path: str, token: str) -> str:
    return f"{settings.PORTAL_BASE_URL}{path}?token={quote(token)}"


def send_invite(user: User, token: str) -> None:
    link = _link("/portal/accept-invite", token)
    _send(
        "Your portal invitation",
        (
            f"Hello {user.name},\n\n"
            "An account has been created for you in the client portal.\n"
            f"Set your password using this single-use link, valid for 24 hours:\n\n{link}\n\n"
            "If you were not expecting this, ignore the message and contact the practice.\n"
        ),
        [user.email],
    )


def send_verification(user: User, token: str) -> None:
    link = _link("/portal/verify-email", token)
    _send(
        "Confirm your portal email",
        f"Confirm your email address with this single-use link:\n\n{link}\n",
        [user.email],
    )


def send_password_reset(user: User, token: str) -> None:
    link = _link("/portal/reset-password", token)
    _send(
        "Reset your portal password",
        (
            "Use this single-use link to choose a new password. It expires in 24 hours.\n\n"
            f"{link}\n\nIf you did not ask for this, no action is needed.\n"
        ),
        [user.email],
    )


def send_mfa_changed(user: User) -> None:
    _send(
        "Your portal sign-in settings changed",
        "A second factor was added or removed from your account. "
        "If this was not you, contact the practice immediately.\n",
        [user.email],
    )


# --- lockout -------------------------------------------------------------------


def is_locked(user: User) -> bool:
    return bool(user.locked_until and user.locked_until > timezone.now())


def register_failure(user: User, request=None) -> bool:
    """Increment the failure count; lock after the configured threshold.

    Returns True when this call locked the account.
    """
    user.failed_attempts += 1
    locked = False
    if user.failed_attempts >= settings.LOGIN_MAX_FAILURES:
        user.locked_until = timezone.now() + timedelta(seconds=settings.LOGIN_LOCKOUT_SECONDS)
        user.failed_attempts = 0
        locked = True
    user.save(update_fields=["failed_attempts", "locked_until"])
    if locked:
        record(
            action=AuditAction.LOGIN_LOCKED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
            metadata={"lockout_seconds": settings.LOGIN_LOCKOUT_SECONDS},
        )
    return locked


def register_success(user: User, request=None) -> None:
    """Reset the failure counter and audit an unlock if the lock had expired."""
    was_locked = user.locked_until is not None
    update_fields = []
    if user.failed_attempts:
        user.failed_attempts = 0
        update_fields.append("failed_attempts")
    if user.locked_until is not None:
        user.locked_until = None
        update_fields.append("locked_until")
    if update_fields:
        user.save(update_fields=update_fields)
    if was_locked:
        record(
            action=AuditAction.LOGIN_UNLOCKED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )


def unlock_user(user: User, *, request=None, actor=None) -> None:
    user.locked_until = None
    user.failed_attempts = 0
    user.save(update_fields=["locked_until", "failed_attempts"])
    record(
        action=AuditAction.LOGIN_UNLOCKED,
        request=request,
        actor=actor,
        object_type="user",
        object_id=user.pk,
        metadata={"manual": True},
    )


# --- TOTP MFA ------------------------------------------------------------------


def new_totp_secret() -> str:
    return pyotp.random_base32()


def totp_provisioning_uri(user: User, secret: str) -> str:
    return pyotp.TOTP(secret).provisioning_uri(name=user.email, issuer_name=settings.TOTP_ISSUER)


def verify_totp(user: User, code: str) -> bool:
    """Verify a TOTP code and reject replay of the same time step."""
    secret = user.totp_secret
    if not secret:
        return False
    cleaned = "".join(ch for ch in (code or "") if ch.isdigit())
    if len(cleaned) != 6:
        return False
    totp = pyotp.TOTP(secret)
    now = timezone.now()
    step = int(now.timestamp()) // 30
    window = settings.TOTP_VALID_WINDOW
    for offset in range(-window, window + 1):
        candidate_step = step + offset
        if user.totp_last_step is not None and candidate_step <= user.totp_last_step:
            continue
        if hmac.compare_digest(totp.at(candidate_step * 30), cleaned):
            user.totp_last_step = candidate_step
            user.save(update_fields=["totp_last_step"])
            return True
    return False


def generate_recovery_codes(user: User, *, count: int | None = None) -> list[str]:
    """Replace a user's recovery codes. Returns the plaintext list exactly once.

    Codes are hashed with SHA-256, not the password hasher. Each code carries
    60 bits of entropy from ``secrets``, well beyond guessing range, so a slow
    key-derivation function adds nothing. Argon2 here cost about 2 seconds per
    code on a small instance, which made ten of them exceed the portal's proxy
    timeout and report a failure for an enrolment that had actually succeeded.
    """
    count = count or settings.RECOVERY_CODE_COUNT
    plaintext: list[str] = []
    rows = []
    for _ in range(count):
        raw = secrets.token_hex(10)  # 80 bits
        pretty = f"{raw[:4]}-{raw[4:8]}-{raw[8:12]}-{raw[12:]}".upper()
        plaintext.append(pretty)
        rows.append(RecoveryCode(user=user, code_hash=_recovery_hash(raw)))
    with transaction.atomic():
        RecoveryCode.objects.filter(user=user).delete()
        RecoveryCode.objects.bulk_create(rows)
    return plaintext


def _recovery_hash(cleaned: str) -> str:
    """A fixed-shape digest, so stored values are distinguishable by prefix."""
    return "sha256$" + hashlib.sha256(cleaned.lower().encode()).hexdigest()


def verify_recovery_code(user: User, code: str) -> bool:
    cleaned = (code or "").strip().lower().replace("-", "").replace(" ", "")
    if not cleaned:
        return False
    digest = _recovery_hash(cleaned)
    for entry in RecoveryCode.objects.filter(user=user, used_at__isnull=True):
        # Codes are hashed without a per-row salt, so a plain comparison is
        # enough; compare in constant time anyway.
        if hmac.compare_digest(digest, entry.code_hash):
            entry.used_at = timezone.now()
            entry.save(update_fields=["used_at"])
            return True
    return False


# --- passkeys ------------------------------------------------------------------


def credential_id_to_text(credential_id: bytes) -> str:
    import base64

    return base64.urlsafe_b64encode(credential_id).decode("ascii").rstrip("=")


def text_to_credential_id(value: str) -> bytes:
    import base64

    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


def store_passkey(user: User, verification, *, label: str = "Passkey") -> Passkey:
    credential_id = verification.credential_id
    public_key = verification.credential_public_key
    passkey = Passkey.objects.create(
        user=user,
        credential_id=credential_id_to_text(credential_id),
        public_key=bytes(public_key),
        sign_count=verification.sign_count,
        label=(label or "Passkey").strip()[:80] or "Passkey",
        aaguid=str(getattr(verification, "aaguid", "") or "")[:64],
    )
    user.refresh_mfa_enabled()
    return passkey


def touch_passkey(passkey: Passkey, sign_count: int) -> None:
    passkey.sign_count = sign_count
    passkey.last_used_at = timezone.now()
    passkey.save(update_fields=["sign_count", "last_used_at"])


# --- helpers -------------------------------------------------------------------


def normalize_email(value: str) -> str:
    return (value or "").strip().lower()


def hash_token_for_log(token: str) -> str:  # pragma: no cover - defensive helper
    return hashlib.sha256(token.encode()).hexdigest()[:12]


def staff_roles() -> set[str]:
    return {Role.PARTNER.value, Role.MANAGER.value, Role.STAFF.value}
