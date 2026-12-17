from django.urls import path

from . import views

app_name = "accounts"

urlpatterns = [
    path("auth/csrf/", views.CsrfView.as_view(), name="csrf"),
    path("auth/login/", views.LoginView.as_view(), name="login"),
    path("auth/logout/", views.LogoutView.as_view(), name="logout"),
    path("auth/session/", views.SessionView.as_view(), name="session"),
    path("auth/mfa/totp/verify/", views.TotpVerifyView.as_view(), name="mfa-totp-verify"),
    path(
        "auth/mfa/recovery/verify/",
        views.RecoveryVerifyView.as_view(),
        name="mfa-recovery-verify",
    ),
    path("auth/mfa/totp/enrol/", views.TotpEnrollStartView.as_view(), name="mfa-totp-enrol"),
    path(
        "auth/mfa/totp/enrol/confirm/",
        views.TotpEnrollConfirmView.as_view(),
        name="mfa-totp-enrol-confirm",
    ),
    path(
        "auth/mfa/recovery/regenerate/",
        views.RecoveryRegenerateView.as_view(),
        name="mfa-recovery-regenerate",
    ),
    path("auth/mfa/disable/", views.MfaDisableView.as_view(), name="mfa-disable"),
    path(
        "auth/passkey/login/start/",
        views.PasskeyLoginStartView.as_view(),
        name="passkey-login-start",
    ),
    path(
        "auth/passkey/login/finish/",
        views.PasskeyLoginFinishView.as_view(),
        name="passkey-login-finish",
    ),
    path(
        "auth/passkey/register/start/",
        views.PasskeyRegisterStartView.as_view(),
        name="passkey-register-start",
    ),
    path(
        "auth/passkey/register/finish/",
        views.PasskeyRegisterFinishView.as_view(),
        name="passkey-register-finish",
    ),
    path("auth/passkeys/", views.PasskeyListView.as_view(), name="passkey-list"),
    path(
        "auth/passkeys/<uuid:pk>/remove/",
        views.PasskeyRemoveView.as_view(),
        name="passkey-remove",
    ),
    path("auth/password/reset/", views.PasswordResetRequestView.as_view(), name="password-reset"),
    path(
        "auth/password/reset/confirm/",
        views.PasswordResetConfirmView.as_view(),
        name="password-reset-confirm",
    ),
    path("auth/invite/accept/", views.AcceptInviteView.as_view(), name="invite-accept"),
    path("auth/verify-email/", views.VerifyEmailView.as_view(), name="verify-email"),
    path(
        "auth/verify-email/resend/",
        views.VerifyEmailRequestView.as_view(),
        name="verify-email-resend",
    ),
    path(
        "auth/password/change/",
        views.PasswordChangeView.as_view(),
        name="password-change",
    ),
    path("users/", views.UserListView.as_view(), name="user-list"),
    path("users/invite/", views.InviteView.as_view(), name="user-invite"),
    path("users/<uuid:pk>/", views.UserDetailView.as_view(), name="user-detail"),
    path("users/<uuid:pk>/unlock/", views.UnlockUserView.as_view(), name="user-unlock"),
    path("me/", views.MeView.as_view(), name="me"),
]
