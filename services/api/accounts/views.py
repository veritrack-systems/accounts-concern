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
from clients.tenancy import PartnerPermission, StaffPermission

from . import passkeys as passkey_service
from .auth import (
    BOOTSTRAP_SESSION_KEY,
    CHALLENGE_SESSION_KEY,
    LoginBlocked,
    authenticate_and_login,
    login_without_password,
    logout,
)
from .models import AccountToken, Role, User
from .serializers import (
    InviteSerializer,
    LoginSerializer,
    PasskeyLoginFinishSerializer,
    PasskeyLoginStartSerializer,
    PasskeyRegisterFinishSerializer,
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


def _user_payload(user: User) -> dict:
    from clients.tenancy import clients_for_user

    visible = clients_for_user(user)
    return {
        "id": str(user.pk),
        "email": user.email,
        "name": user.name,
        "role": user.role,
        "has_mfa": user.has_mfa,
        "is_email_verified": user.is_email_verified,
        "client_ids": [str(pk) for pk in visible.values_list("id", flat=True)],
        "clients": [
            {"id": str(pk), "display_name": name}
            for pk, name in visible.values_list("id", "display_name")
        ],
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
        return Response({"status": "ok", "user": _user_payload(user)})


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
        return Response({"status": "ok", "user": _user_payload(user)})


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
        return Response({"status": "ok", "user": _user_payload(user), "remaining": remaining})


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
        try:
            verification = passkey_service.verify_authentication(
                credential=credential, expected_challenge=challenge, passkey=passkey
            )
        except passkey_service.PasskeyError:
            return Response({"status": "error", "detail": "Passkey not recognised."}, status=400)
        from .services import touch_passkey

        touch_passkey(passkey, verification.new_sign_count)
        user = passkey.user
        request.session.pop(CHALLENGE_SESSION_KEY, None)
        login_without_password(request, user)
        record(
            action=AuditAction.PASSKEY_LOGIN,
            request=request,
            actor=user,
            object_type="user",
            object_id=user.pk,
        )
        return Response({"status": "ok", "user": _user_payload(user)})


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
        return Response({"status": "ok", "id": str(passkey.pk)}, status=201)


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
        passkey = request.user.passkeys.filter(pk=pk).first()
        if passkey is None:
            return Response({"status": "error", "detail": "Not found."}, status=404)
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
        return Response({"status": "ok", "recovery_codes": recovery}, status=201)


class RecoveryRegenerateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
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
        if user.is_staff_role:
            return Response(
                {"status": "error", "detail": "Staff accounts must keep a second factor."},
                status=403,
            )
        user.totp_secret_encrypted = ""
        user.totp_confirmed = False
        user.totp_last_step = None
        user.refresh_mfa_enabled()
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
        if data["role"] == Role.PARTNER and not request.user.is_partner:
            return Response(
                {"status": "error", "detail": "Only a partner can invite a partner."}, status=403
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


class UserDetailView(APIView):
    permission_classes = [StaffPermission]

    def patch(self, request, pk):
        user = User.objects.filter(pk=pk).first()
        if user is None:
            return Response({"status": "error", "detail": "Not found."}, status=404)
        if user.role == Role.PARTNER and not request.user.is_partner:
            return Response({"status": "error", "detail": "Not found."}, status=404)
        serializer = UserUpdateSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        changed = set(serializer.validated_data)
        serializer.save()
        record(
            action=AuditAction.USER_PERMISSIONS_CHANGED,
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
        return Response({"status": "ok", "user": _user_payload(request.user)})
