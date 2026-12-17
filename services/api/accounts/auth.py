"""Session login, logout, and the MFA gate.

Django owns the session. Login rotates the session key (``cycle_key``) so a
fixation attempt cannot reuse a pre-login session id. Staff without a second
factor are stopped here, before a portal view runs.
"""

from __future__ import annotations

from django.contrib.auth import authenticate
from django.contrib.auth import login as django_login
from django.contrib.auth import logout as django_logout

from audit.models import AuditAction
from audit.services import record
from clients.tenancy import clients_for_user

from .models import Role, User
from .services import is_locked, register_failure, register_success

CHALLENGE_SESSION_KEY = "mfa_challenge_user"

# Set for a staff account that proved its password but has no second factor yet.
# It allows only the enrolment endpoints, so a new invitee can add an
# authenticator without ever holding a usable portal session. Cleared the moment
# a factor is confirmed, and rejected everywhere else by ``can_use_portal``.
BOOTSTRAP_SESSION_KEY = "mfa_enrolment_user"


class LoginBlocked(Exception):
    """Login refused for a reason that is safe to show the user."""

    def __init__(self, reason: str, *, status: int = 400):
        super().__init__(reason)
        self.reason = reason
        self.status = status


def _needs_mfa(user: User) -> bool:
    return user.is_staff_role


def authenticate_and_login(request, *, email: str, password: str) -> tuple[User, bool]:
    """Return ``(user, mfa_required)``. ``True`` means no usable portal session yet."""
    normalized = (email or "").strip().lower()
    candidate = User.objects.filter(email=normalized).first()

    if candidate is not None and is_locked(candidate):
        record(
            action=AuditAction.LOGIN_FAILED,
            request=request,
            actor=candidate,
            object_type="user",
            object_id=candidate.pk,
            metadata={"reason": "locked"},
        )
        raise LoginBlocked("The account is locked. Try again later.", status=423)

    user = authenticate(request, email=normalized, password=password)
    if user is None:
        if candidate is not None:
            register_failure(candidate, request)
        else:
            # Do not reveal whether the address exists.
            pass
        record(
            action=AuditAction.LOGIN_FAILED,
            request=request,
            object_type="user",
            object_id=getattr(candidate, "pk", ""),
            metadata={"reason": "invalid_credentials"},
        )
        raise LoginBlocked("Email or password is not correct.", status=400)

    if not user.is_active:
        raise LoginBlocked("This account is not active.", status=403)

    # Staff must present a second factor. Do not establish a usable session
    # before it: the caller stores a challenge and finishes in TotpVerifyView /
    # PasskeyLoginFinishView / RecoveryVerifyView, each of which calls
    # ``login_without_password``. A password-only staff request therefore never
    # leaves an authenticated session behind nothing but a pending challenge.
    if _needs_mfa(user):
        if not user.has_mfa:
            # A correct password, but no factor yet. Hand back a bootstrap
            # session that reaches the enrolment endpoints and nothing else.
            # Without it a new invitee can never enrol: the enrolment views
            # require a session, and a staff session requires a factor.
            record(
                action=AuditAction.LOGIN_SUCCEEDED,
                request=request,
                actor=user,
                object_type="user",
                object_id=user.pk,
                metadata={"role": user.role, "stage": "enrolment"},
            )
            request.session[BOOTSTRAP_SESSION_KEY] = str(user.pk)
            request.session.cycle_key()
            return user, True
        register_success(user, request)
        request.session[CHALLENGE_SESSION_KEY] = str(user.pk)
        request.session.cycle_key()
        record(
            action=AuditAction.LOGIN_SUCCEEDED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
            metadata={"role": user.role, "stage": "password"},
        )
        return user, True

    register_success(user, request)

    # Rotate the session to prevent fixation, then record the authenticated user.
    if request.session.session_key:
        record(
            action=AuditAction.SESSION_ROTATED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )
    django_login(request, user)
    request.session.cycle_key()

    record(
        action=AuditAction.LOGIN_SUCCEEDED,
        request=request,
        actor=user,
        object_type="user",
        object_id=user.pk,
        metadata={"role": user.role},
    )
    return user, False


def login_without_password(request, user: User) -> None:
    """Used after a successful passkey or recovery-code step."""
    django_login(request, user)
    request.session.cycle_key()
    record(
        action=AuditAction.LOGIN_SUCCEEDED,
        request=request,
        actor=user,
        object_type="user",
        object_id=user.pk,
        metadata={"method": "second_factor"},
    )


def logout(request) -> None:
    user = getattr(request, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        record(
            action=AuditAction.LOGOUT,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )
    django_logout(request)  # flushes the server-side session


def can_use_portal(user: User) -> bool:
    """The single definition of a usable portal session.

    ``clients.tenancy.PortalPermission`` delegates to this, so the rule that
    gate and the rule this function states cannot drift. A CLIENT account that
    has not proven its address is refused here; enrolling a second factor does
    not stand in for that proof.
    """
    if not getattr(user, "is_authenticated", False) or not user.is_active:
        return False
    if user.is_staff_role and not user.has_mfa:
        return False
    if user.role == Role.CLIENT and not user.is_email_verified:
        return False
    return True


def portal_block_reason(user: User) -> str | None:
    """Why ``can_use_portal`` says no, as a status the sign-in UI understands."""
    if not user.is_active:
        return "inactive"
    if user.is_staff_role and not user.has_mfa:
        return "enrolment_required"
    if user.role == Role.CLIENT and not user.is_email_verified:
        return "email_unverified"
    return None


def client_scope_for(user: User) -> list[str]:
    return [str(pk) for pk in clients_for_user(user).values_list("id", flat=True)]


# Re-export for view modules that want to inspect reasons.
__all__ = [
    "LoginBlocked",
    "authenticate_and_login",
    "login_without_password",
    "logout",
    "can_use_portal",
    "portal_block_reason",
    "client_scope_for",
]
