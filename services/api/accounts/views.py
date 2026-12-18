"""Authentication, MFA, passkey and user-management endpoints.

These are the BFF's upstream. Every response is JSON. CSRF is enforced by DRF's
SessionAuthentication on unsafe methods; the BFF forwards the token.
"""

from __future__ import annotations

import logging

from django.db import transaction
from django.utils import timezone
from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from audit.models import AuditAction
from audit.services import record
from clients.tenancy import PartnerPermission, StaffPermission, clients_for_user

from . import passkeys as passkey_service
from .auth import (
    BOOTSTRAP_SESSION_KEY,
    CHALLENGE_SESSION_KEY,
    LoginBlocked,
    authenticate_and_login,
    can_use_portal,
    login_without_password,
    logout,
    portal_block_reason,
)
from .models import AccountToken, Role, User, may_manage
from .serializers import (
    CurrentPasswordSerializer,
    InviteSerializer,
    LoginSerializer,
    PasskeyLoginFinishSerializer,
    PasskeyLoginStartSerializer,
    PasskeyRegisterFinishSerializer,
    PasswordChangeSerializer,
    PasswordResetRequestSerializer,
    RecoveryCodeSerializer,
    SetPasswordSerializer,
    TotpEnrollSerializer,
    UserSerializer,
    UserUpdateSerializer,
)
from .services import (
    consume_token,
    generate_recovery_codes,
    is_locked,
    issue_token,
    new_totp_secret,
    send_invite,
    send_password_reset,
    send_verification,
    totp_provisioning_uri,
    unlock_user,
    verify_recovery_code,
    verify_totp,
)

logger = logging.getLogger(__name__)


class EnrolmentPermission(BasePermission):
    """Allow an authenticated user, or a password-only bootstrap session.

    A staff account with no second factor cannot hold a portal session, but it
    still has to reach the enrolment endpoints or it can never gain one. The
    bootstrap session therefore authorises these four views and nothing else.
    CSRF is enforced explicitly because DRF's SessionAuthentication only does so
    for a session-authenticated user, and a bootstrap session is not one.
    """

    message = "Sign in to continue."

    def has_permission(self, request, view) -> bool:
        user = request.user
        if user is not None and user.is_authenticated:
            if not user.is_active:
                return False
            request.enrolment_user = user
            return True

        bootstrap_pk = request.session.get(BOOTSTRAP_SESSION_KEY)
        if not bootstrap_pk:
            return False
        user = User.objects.filter(pk=bootstrap_pk, is_active=True).first()
        if user is None:
            request.session.pop(BOOTSTRAP_SESSION_KEY, None)
            return False
        # This path is anonymous to DRF, so apply Django's CSRF check by hand.
        SessionAuthentication().enforce_csrf(request)
        request.enrolment_user = user
        return True


def _enrolment_user(request) -> User:
    return request.enrolment_user


def _require_current_password(request):
    """Step-up check for changing second factors.

    A stolen session must not be enough to remove a passkey, regenerate
    recovery codes or switch MFA off: those changes silently downgrade the
    account. Require the current password on every call, and return the error
    response when it is absent or wrong; ``None`` means the caller re-authenticated.
    """
    serializer = CurrentPasswordSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    password = serializer.validated_data.get("password", "")
    if not password or not request.user.check_password(password):
        return Response(
            {"status": "error", "detail": "Enter your current password."}, status=400
        )
    return None


def _finish_enrolment(request, user: User) -> None:
    """Drop the bootstrap session and establish a real one."""
    request.session.pop(BOOTSTRAP_SESSION_KEY, None)
    login_without_password(request, user)


class LoginThrottle(SimpleRateThrottle):
    scope = "login"

    def get_cache_key(self, request, view):
        return self.cache_format % {
            "scope": self.scope,
            "ident": self.get_ident(request),
        }


class ResetThrottle(SimpleRateThrottle):
    scope = "password_reset"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class MfaThrottle(SimpleRateThrottle):
    scope = "mfa"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


def _set_portal_csrf_cookie(request, response: Response) -> Response:
    """Keep the JS-readable ``portal_csrf`` cookie aligned with the Django CSRF secret.

    ``django_login()`` rotates the CSRF secret (``rotate_token``). The new secret
    goes into the HttpOnly ``portal_csrftoken`` cookie, but the separate
    ``portal_csrf`` cookie is only written by ``GET /auth/csrf/``. After sign-in
    it therefore still held the pre-login token, so the portal client echoed a
    stale ``X-CSRFToken`` and the next unsafe request — sign-out included —
    failed with 403 until the page fetched a fresh token. Writing the rotated
    token here closes that gap.
    """
    from django.conf import settings
    from django.middleware.csrf import get_token

    token = get_token(request)
    response.set_cookie(
        "portal_csrf",
        token,
        secure=not settings.DEBUG,
        samesite="Lax",
        httponly=False,
        path="/",
        max_age=settings.SESSION_COOKIE_AGE,
    )
    return response


def _user_payload(user: User) -> dict:
    """The session payload the portal shell and pages shape themselves around.

    ``capabilities`` is the server's answer to "what may this person do", so the
    UI can hide an action instead of showing one that fails. The API remains the
    authority: every capability here is enforced by a permission class or a
    view-level check, and this list mirrors those checks.
    """
    from clients.models import ClientMembership
    from clients.tenancy import clients_for_user, rls_scope

    # Login and MFA verification resolve the user inside the view, after the
    # RLS middleware already saw an anonymous request. Set the session context
    # here so the FORCEd client-scoped policies return this user's rows.
    with rls_scope(user):
        visible = clients_for_user(user)
        is_staff = user.is_staff_role
        # A client may only upload or message where the membership grants it.
        upload_clients: list[str] = []
        message_clients: list[str] = []
        if user.role == Role.CLIENT:
            memberships = ClientMembership.objects.filter(
                user=user, client__in=visible
            ).values("client_id", "can_upload", "can_message")
            for row in memberships:
                if row["can_upload"]:
                    upload_clients.append(str(row["client_id"]))
                if row["can_message"]:
                    message_clients.append(str(row["client_id"]))
        else:
            ids = [str(pk) for pk in visible.values_list("id", flat=True)]
            upload_clients = ids
            message_clients = ids
        client_ids = [str(pk) for pk in visible.values_list("id", flat=True)]
        clients = [
            {"id": str(pk), "display_name": name}
            for pk, name in visible.values_list("id", "display_name")
        ]
        # The shell shows an unread badge on every portal page. Computing the
        # count here means the Next.js server needs a single API call per page
        # render instead of a second whole thread-list fetch (which serialised
        # up to 200 threads and their messages).
        from messaging.models import Message
        from messaging.views import visible_threads

        unread_messages = (
            Message.objects.filter(thread__in=visible_threads(user))
            .exclude(sender=user)
            .exclude(receipts__user=user)
            .count()
        )

    return {
        "id": str(user.pk),
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "has_mfa": user.has_mfa,
        "is_email_verified": user.is_email_verified,
        "client_ids": client_ids,
        "clients": clients,
        "unread_messages": unread_messages,
        "capabilities": {
            # Administration.
            "manage_team": is_staff,
            "manage_assignments": user.is_elevated,
            "create_clients": user.is_partner,
            "view_audit": user.is_partner,
            "unlock_users": user.is_partner,
            # Work.
            "create_tasks": is_staff,
            "create_requests": is_staff,
            "book_for_client": is_staff,
            # Per-client grants, so a screen can hide the control for a client
            # the person may read but not write to.
            "upload_clients": upload_clients,
            "message_clients": message_clients,
        },
    }


class LoginView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user, mfa_required = authenticate_and_login(
                request,
                email=serializer.validated_data["email"],
                password=serializer.validated_data["password"],
            )
        except LoginBlocked as blocked:
            return Response({"status": "error", "detail": blocked.reason}, status=blocked.status)

        if mfa_required:
            if user.has_mfa:
                return Response(
                    {"status": "mfa_required", "methods": _mfa_methods(user)}, status=200
                )
            # Password accepted, no factor yet. The session can reach only the
            # enrolment endpoints; the client must send the user there.
            return Response({"status": "enrolment_required"}, status=200)

        # A client whose address was never verified gets a session but no
        # portal. The UI shows the resend option on this status.
        reason = portal_block_reason(user)
        if reason is not None:
            return _set_portal_csrf_cookie(
                request, Response({"status": reason, "user": _user_payload(user)}, status=200)
            )

        return _set_portal_csrf_cookie(
            request, Response({"status": "ok", "user": _user_payload(user)})
        )


class LogoutView(APIView):
    def post(self, request):
        logout(request)
        return Response({"status": "ok"})


class SessionView(APIView):
    # The global default permission is IsAuthenticated, but this endpoint must
    # also report a pending challenge or bootstrap session, neither of which is
    # an authenticated Django user. Keep session authentication, so a signed-in
    # caller is recognised, and relax only the permission. It returns nothing
    # but the caller's own state.
    permission_classes = [AllowAny]

    def get(self, request):
        # Pending sessions never pass through django_login, so request.user is
        # anonymous for them. Check the session markers before the auth check,
        # or every pending state would read as "not signed in".
        user_pk = request.session.get(CHALLENGE_SESSION_KEY)
        if user_pk and User.objects.filter(pk=user_pk, is_active=True).exists():
            return Response({"status": "mfa_required"}, status=200)
        bootstrap_pk = request.session.get(BOOTSTRAP_SESSION_KEY)
        if bootstrap_pk and User.objects.filter(pk=bootstrap_pk, is_active=True).exists():
            return Response({"status": "enrolment_required"}, status=200)

        user = request.user
        if not user.is_authenticated or not user.is_active:
            return Response({"status": "error", "detail": "Not signed in."}, status=401)
        # An unverified client can hold a session but not use the portal. Say so
        # explicitly instead of reporting "ok" and failing on the next request.
        reason = portal_block_reason(user)
        if reason is not None:
            return Response({"status": reason, "user": _user_payload(user)}, status=200)
        return Response({"status": "ok", "user": _user_payload(user)})


class CsrfView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    def get(self, request):
        from django.conf import settings
        from django.middleware.csrf import get_token

        token = get_token(request)
        response = Response({"csrfToken": token})
        # The portal's CSRF cookie is HttpOnly so page scripts cannot read it.
        # A separate, JS-readable cookie carries the same token for clients that
        # send X-CSRFToken themselves; the BFF reads it server-side too.
        response.set_cookie(
            "portal_csrf",
            token,
            secure=not settings.DEBUG,
            samesite="Lax",
            httponly=False,
            path="/",
            max_age=settings.SESSION_COOKIE_AGE,
        )
        return response


def _mfa_methods(user: User) -> list[str]:
    methods = []
    if user.totp_confirmed:
        methods.append("totp")
    if user.passkeys.exists():
        methods.append("passkey")
    methods.append("recovery")
    return methods


class TotpVerifyView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [MfaThrottle]

    def post(self, request):
        user = _challenge_user(request)
        if user is None:
            return Response({"status": "error", "detail": "Start again."}, status=400)
        serializer = TotpEnrollSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not verify_totp(user, serializer.validated_data["code"]):
            record(
                action=AuditAction.MFA_FAILED,
                request=request,
                actor=user,
                object_type="user",
                object_id=user.pk,
                metadata={"method": "totp"},
            )
            return Response({"status": "error", "detail": "That code is not valid."}, status=400)
        request.session.pop(CHALLENGE_SESSION_KEY, None)
        login_without_password(request, user)
        record(
            action=AuditAction.MFA_VERIFIED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
            metadata={"method": "totp"},
        )
        return _set_portal_csrf_cookie(
            request, Response({"status": "ok", "user": _user_payload(user)})
        )


class RecoveryVerifyView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [MfaThrottle]

    def post(self, request):
        user = _challenge_user(request)
        if user is None:
            return Response({"status": "error", "detail": "Start again."}, status=400)
        serializer = RecoveryCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not verify_recovery_code(user, serializer.validated_data["code"]):
            record(
                action=AuditAction.MFA_FAILED,
                request=request,
                actor=user,
                object_type="user",
                object_id=user.pk,
                metadata={"method": "recovery"},
            )
            return Response({"status": "error", "detail": "That code is not valid."}, status=400)
        request.session.pop(CHALLENGE_SESSION_KEY, None)
        login_without_password(request, user)
        record(
            action=AuditAction.RECOVERY_CODE_USED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )
        remaining = user.recovery_codes.filter(used_at__isnull=True).count()
        return _set_portal_csrf_cookie(
            request,
            Response({"status": "ok", "user": _user_payload(user), "remaining": remaining}),
        )


def _challenge_user(request) -> User | None:
    user_pk = request.session.get(CHALLENGE_SESSION_KEY)
    if not user_pk:
        return None
    return User.objects.filter(pk=user_pk, is_active=True).first()


class PasskeyLoginStartView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [MfaThrottle]

    def post(self, request):
        serializer = PasskeyLoginStartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data.get("email", "")
        user = User.objects.filter(email=email).first() if email else None
        if user is not None and (not user.is_active or is_locked(user)):
            user = None
        options_json, challenge = passkey_service.authentication_options(user)
        request.session["passkey_challenge"] = challenge
        request.session["passkey_user"] = str(user.pk) if user else ""
        return Response({"status": "ok", "options": passkey_service.options_as_dict(options_json)})


class PasskeyLoginFinishView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [MfaThrottle]

    def post(self, request):
        serializer = PasskeyLoginFinishSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        challenge = request.session.pop("passkey_challenge", "")
        if not challenge:
            return Response({"status": "error", "detail": "Start again."}, status=400)
        credential = serializer.validated_data["credential"]
        raw_id = credential.get("id") or credential.get("rawId") or ""
        if not raw_id:
            return Response({"status": "error", "detail": "Invalid passkey."}, status=400)
        from .models import Passkey

        passkey = (
            Passkey.objects.filter(
                credential_id=passkey_service._canonical_credential_id(raw_id)
            )
            .select_related("user")
            .first()
        )
        if passkey is None or not passkey.user.is_active:
            return Response({"status": "error", "detail": "Passkey not recognised."}, status=400)
        user = passkey.user
        # Lockout is checked here as well as at start, because a challenge can
        # be started before the lock and finished after it. Without this a
        # locked user could still sign in with a passkey.
        if is_locked(user):
            record(
                action=AuditAction.LOGIN_FAILED,
                request=request,
                actor=user,
                object_type="user",
                object_id=user.pk,
                metadata={"reason": "locked", "method": "passkey"},
            )
            return Response(
                {"status": "error", "detail": "The account is locked. Try again later."},
                status=423,
            )
        try:
            verification = passkey_service.verify_authentication(
                credential=credential, expected_challenge=challenge, passkey=passkey
            )
        except passkey_service.PasskeyError:
            return Response({"status": "error", "detail": "Passkey not recognised."}, status=400)
        from .services import touch_passkey

        touch_passkey(passkey, verification.new_sign_count)
        request.session.pop(CHALLENGE_SESSION_KEY, None)
        login_without_password(request, user)
        record(
            action=AuditAction.PASSKEY_LOGIN,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )
        return _set_portal_csrf_cookie(
            request, Response({"status": "ok", "user": _user_payload(user)})
        )


class PasskeyRegisterStartView(APIView):
    permission_classes = [EnrolmentPermission]

    def post(self, request):
        user = _enrolment_user(request)
        options_json, challenge = passkey_service.registration_options(user)
        request.session["passkey_reg_challenge"] = challenge
        return Response({"status": "ok", "options": passkey_service.options_as_dict(options_json)})


class PasskeyRegisterFinishView(APIView):
    permission_classes = [EnrolmentPermission]

    def post(self, request):
        serializer = PasskeyRegisterFinishSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = _enrolment_user(request)
        challenge = request.session.pop("passkey_reg_challenge", "")
        if not challenge:
            return Response({"status": "error", "detail": "Start again."}, status=400)
        try:
            verification = passkey_service.verification_from_registration(
                serializer.validated_data["credential"], challenge
            )
        except passkey_service.PasskeyError:
            return Response({"status": "error", "detail": "Passkey not recognised."}, status=400)
        from .services import store_passkey

        passkey = store_passkey(
            user, verification, label=serializer.validated_data.get("label", "")
        )
        record(
            action=AuditAction.PASSKEY_ADDED,
            request=request,
            actor=user,
            object_type="passkey",
            object_id=passkey.pk,
        )
        # A first passkey is a second factor, so it also completes bootstrap.
        user.refresh_mfa_enabled()
        _finish_enrolment(request, user)
        return _set_portal_csrf_cookie(
            request, Response({"status": "ok", "id": str(passkey.pk)}, status=201)
        )


class PasskeyListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "passkeys": [
                    {
                        "id": str(pk.pk),
                        "label": pk.label,
                        "created_at": pk.created_at,
                        "last_used_at": pk.last_used_at,
                    }
                    for pk in request.user.passkeys.all()
                ]
            }
        )


class PasskeyRemoveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        failed = _require_current_password(request)
        if failed is not None:
            return failed
        passkey = request.user.passkeys.filter(pk=pk).first()
        if passkey is None:
            return Response({"status": "error", "detail": "Not found."}, status=404)
        # Staff must always hold a second factor. Removing the last passkey of a
        # staff account with no authenticator would lock it out of the portal
        # (and out of enrolment, since enrolment needs a session).
        if request.user.is_staff_role:
            remaining = request.user.passkeys.exclude(pk=passkey.pk).exists()
            if not remaining and not request.user.totp_confirmed:
                return Response(
                    {
                        "status": "error",
                        "detail": "Staff accounts must keep a second factor.",
                    },
                    status=400,
                )
        passkey.delete()
        request.user.refresh_mfa_enabled()
        record(
            action=AuditAction.PASSKEY_REMOVED,
            request=request,
            actor=request.user,
            object_type="passkey",
            object_id=pk,
        )
        return Response({"status": "ok"})


class TotpEnrollStartView(APIView):
    permission_classes = [EnrolmentPermission]

    def post(self, request):
        user = _enrolment_user(request)
        if user.totp_confirmed:
            return Response(
                {"status": "error", "detail": "An authenticator is already enrolled."}, status=409
            )
        secret = new_totp_secret()
        user.totp_secret = secret
        user.totp_confirmed = False
        user.save(update_fields=["totp_secret_encrypted", "totp_confirmed"])
        return Response(
            {
                "status": "ok",
                "secret": secret,
                "otpauth_url": totp_provisioning_uri(user, secret),
            }
        )


class TotpEnrollConfirmView(APIView):
    permission_classes = [EnrolmentPermission]
    throttle_classes = [MfaThrottle]

    def post(self, request):
        serializer = TotpEnrollSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = _enrolment_user(request)
        if user.totp_confirmed:
            return Response({"status": "error", "detail": "Already enrolled."}, status=409)
        if not verify_totp(user, serializer.validated_data["code"]):
            return Response({"status": "error", "detail": "That code is not valid."}, status=400)
        user.totp_confirmed = True
        # Write mfa_enabled in the same UPDATE. refresh_mfa_enabled() would save
        # it separately, and each extra write is a round trip to the database.
        user.mfa_enabled = True
        user.save(update_fields=["totp_confirmed", "mfa_enabled"])
        recovery = generate_recovery_codes(user)
        record(
            action=AuditAction.MFA_ENROLLED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
            metadata={"method": "totp"},
        )
        # Enrolment is complete: promote the bootstrap session to a real one.
        _finish_enrolment(request, user)
        return _set_portal_csrf_cookie(
            request, Response({"status": "ok", "recovery_codes": recovery}, status=201)
        )


class RecoveryRegenerateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        failed = _require_current_password(request)
        if failed is not None:
            return failed
        codes = generate_recovery_codes(request.user)
        record(
            action=AuditAction.RECOVERY_CODES_REGENERATED,
            request=request,
            actor=request.user,
            object_type="user",
            object_id=request.user.pk,
        )
        return Response({"status": "ok", "recovery_codes": codes}, status=201)


class MfaDisableView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        failed = _require_current_password(request)
        if failed is not None:
            return failed
        if user.is_staff_role:
            return Response(
                {"status": "error", "detail": "Staff accounts must keep a second factor."},
                status=403,
            )
        user.totp_secret_encrypted = ""
        user.totp_confirmed = False
        user.totp_last_step = None
        # Write the cleared factor and the mirror flag in one UPDATE; previously
        # only the flag was saved and the authenticator stayed enrolled.
        user.mfa_enabled = user.passkeys.exists()
        user.save(
            update_fields=[
                "totp_secret_encrypted",
                "totp_confirmed",
                "totp_last_step",
                "mfa_enabled",
            ]
        )
        record(
            action=AuditAction.MFA_DISABLED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )
        return Response({"status": "ok"})


# --- Invitation and recovery ---------------------------------------------------


class InviteView(APIView):
    permission_classes = [StaffPermission]

    def post(self, request):
        serializer = InviteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        # You may only invite a role you can manage. Every staff role could
        # invite, but inviting a manager or partner was previously allowed for
        # anyone: a staff member could invite a manager to an address they
        # control, accept the invitation, and sign in with more rights.
        if not may_manage(request.user.role, data["role"]):
            return Response(
                {
                    "status": "error",
                    "detail": "You cannot invite that role. Ask a partner to do it.",
                },
                status=403,
            )
        with transaction.atomic():
            user = User.objects.create_user(
                data["email"],
                data["name"],
                password=None,
                role=data["role"],
                is_active=True,
                is_staff=data["role"] != Role.CLIENT,
            )
            token = issue_token(user, AccountToken.Kind.INVITE, created_by=request.user)
        send_invite(user, token)
        record(
            action=AuditAction.USER_INVITED,
            request=request,
            actor=request.user,
            object_type="user",
            object_id=user.pk,
            metadata={"role": user.role},
        )
        return Response({"status": "ok", "user": UserSerializer(user).data}, status=201)


class AcceptInviteView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = SetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entry = consume_token(serializer.validated_data["token"], AccountToken.Kind.INVITE)
        if entry is None:
            return Response(
                {"status": "error", "detail": "This link is invalid or has expired."}, status=400
            )
        user = entry.user
        user.set_password(serializer.validated_data["password"])
        user.email_verified_at = timezone.now()
        user.save(update_fields=["password", "email_verified_at"])
        record(
            action=AuditAction.USER_ACTIVATED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )
        return Response({"status": "ok"})


class PasswordResetRequestView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes = [ResetThrottle]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(
            email=serializer.validated_data["email"], is_active=True
        ).first()
        if user is not None:
            token = issue_token(user, AccountToken.Kind.RESET)
            send_password_reset(user, token)
            record(
                action=AuditAction.PASSWORD_RESET_REQUESTED,
                request=request,
                actor=user,
                object_type="user",
                object_id=user.pk,
            )
        # Always the same response: do not confirm whether the address exists.
        return Response({"status": "ok"})


class PasswordResetConfirmView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = SetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entry = consume_token(serializer.validated_data["token"], AccountToken.Kind.RESET)
        if entry is None:
            return Response(
                {"status": "error", "detail": "This link is invalid or has expired."}, status=400
            )
        user = entry.user
        user.set_password(serializer.validated_data["password"])
        user.failed_attempts = 0
        user.locked_until = None
        user.save(update_fields=["password", "failed_attempts", "locked_until"])
        record(
            action=AuditAction.PASSWORD_RESET_COMPLETED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )
        return Response({"status": "ok"})


class VerifyEmailView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]

    def post(self, request):
        token = (request.data or {}).get("token", "")
        entry = consume_token(token, AccountToken.Kind.VERIFY)
        if entry is None:
            return Response({"status": "error", "detail": "Invalid or expired."}, status=400)
        entry.user.email_verified_at = timezone.now()
        entry.user.save(update_fields=["email_verified_at"])
        record(
            action=AuditAction.EMAIL_VERIFIED,
            request=request,
            actor=entry.user,
            object_type="user",
            object_id=entry.user.pk,
        )
        return Response({"status": "ok"})


class VerifyEmailRequestView(APIView):
    """Send a fresh verification link to the signed-in caller.

    A client whose account was created without going through an invitation can
    hold a session and still be refused the portal. Until now nothing issued a
    VERIFY token, so that account was stuck. This is that path.

    Deliberately not ``AllowAny``: the caller must prove they hold the session
    for the address, so this cannot be used to spray mail at arbitrary inboxes.
    """

    permission_classes = [IsAuthenticated]
    throttle_classes = [ResetThrottle]

    def post(self, request):
        user = request.user
        if user.is_email_verified:
            return Response({"status": "ok", "detail": "This address is already verified."})
        token = issue_token(user, AccountToken.Kind.VERIFY, created_by=user)
        send_verification(user, token)
        return Response({"status": "ok", "detail": "Check your inbox for a new link."})


class PasswordChangeView(APIView):
    """Change the password of the signed-in account, knowing the current one.

    A reset link proves control of the mailbox; this proves control of the
    account. Both clear the lockout state so a user who was locked out can get
    back in, and both are audited.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user
        if not user.check_password(serializer.validated_data["current_password"]):
            record(
                action=AuditAction.LOGIN_FAILED,
                request=request,
                actor=user,
                object_type="user",
                object_id=user.pk,
                metadata={"reason": "password_change_wrong_current"},
            )
            return Response(
                {"status": "error", "detail": "That password is not correct."}, status=400
            )
        user.set_password(serializer.validated_data["new_password"])
        user.failed_attempts = 0
        user.locked_until = None
        user.save(update_fields=["password", "failed_attempts", "locked_until"])
        # Changing the password invalidates every other session for this user.
        request.session.cycle_key()
        record(
            action=AuditAction.PASSWORD_CHANGED,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )
        return Response({"status": "ok"})


# --- User management -----------------------------------------------------------


class UserListView(APIView):
    permission_classes = [StaffPermission]

    def get(self, request):
        users = User.objects.all().order_by("email")
        role = request.query_params.get("role")
        if role:
            users = users.filter(role=role)
        search = request.query_params.get("search", "").strip()
        if search:
            users = users.filter(email__icontains=search)
        return Response({"users": UserSerializer(users, many=True).data})


def _can_manage_account(actor: User, target: User) -> bool:
    """Whether ``actor`` may administer ``target`` through the team endpoint.

    Two independent gates, both required:

    * rank — ``may_manage`` (a partner may manage any staff account; other
      roles only strictly lower ones);
    * tenant scope — a CLIENT account may only be managed by staff who share
      at least one client with it. Every staff member used to be able to PATCH
      any client user in any tenant, which is cross-tenant account takeover.
      Partners see every client, so this admits them for any client that has
      at least one membership; clients with no membership are not in scope.

    A target outside either gate is answered as not found, never disclosed.
    """
    if not may_manage(actor.role, target.role):
        return False
    if target.role == Role.CLIENT:
        from clients.models import ClientMembership

        if actor.role == Role.PARTNER:
            # A partner sees every client, so every client account is in scope
            # — including one that has not been given a membership yet.
            return True
        return ClientMembership.objects.filter(
            user=target, client__in=clients_for_user(actor)
        ).exists()
    return True


class UserDetailView(APIView):
    permission_classes = [StaffPermission]

    def patch(self, request, pk):
        user = User.objects.filter(pk=pk).first()
        if user is None:
            return Response({"status": "error", "detail": "Not found."}, status=404)
        # A person cannot administer their own account through this endpoint.
        # Self-service is the password, passkey and recovery endpoints.
        if user == request.user:
            return Response(
                {"status": "error", "detail": "Manage your own account from Security."},
                status=403,
            )
        # Managing an account requires outranking it and, for a client account,
        # sharing at least one client with the caller. Without the rank check a
        # plain staff member could PATCH any other user to partner; without the
        # scope check any staff member could deactivate any tenant's clients.
        if not _can_manage_account(request.user, user):
            # Do not confirm the account exists to someone who cannot manage it.
            return Response({"status": "error", "detail": "Not found."}, status=404)
        serializer = UserUpdateSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        changed = set(serializer.validated_data)
        requested_role = serializer.validated_data.get("role")
        if requested_role and not may_manage(request.user.role, requested_role):
            return Response(
                {"status": "error", "detail": "You cannot grant a role you do not outrank."},
                status=403,
            )
        deactivating = "is_active" in changed and serializer.validated_data["is_active"] is False
        demoting = "role" in changed and user.role == Role.PARTNER
        if (deactivating or demoting) and user.role == Role.PARTNER:
            remaining = (
                User.objects.filter(role=Role.PARTNER, is_active=True)
                .exclude(pk=user.pk)
                .exists()
            )
            if not remaining:
                return Response(
                    {"status": "error", "detail": "The last active partner cannot be removed."},
                    status=409,
                )
        serializer.save()
        record(
            action=AuditAction.USER_DEACTIVATED if deactivating
            else AuditAction.USER_PERMISSIONS_CHANGED,
            request=request,
            actor=request.user,
            object_type="user",
            object_id=user.pk,
            metadata={"fields": sorted(changed), "role": user.role},
        )
        return Response({"status": "ok", "user": UserSerializer(user).data})


class UnlockUserView(APIView):
    permission_classes = [PartnerPermission]

    def post(self, request, pk):
        user = User.objects.filter(pk=pk).first()
        if user is None:
            return Response({"status": "error", "detail": "Not found."}, status=404)
        unlock_user(user, request=request, actor=request.user)
        return Response({"status": "ok"})


class MeView(APIView):
    def get(self, request):
        return Response(
            {
                "status": "ok",
                "user": _user_payload(request.user),
                "can_use_portal": can_use_portal(request.user),
            }
        )
