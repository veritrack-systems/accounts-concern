import uuid

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone

from config import encryption


class Role(models.TextChoices):
    PARTNER = "partner", "Partner"
    MANAGER = "manager", "Manager"
    STAFF = "staff", "Staff"
    CLIENT = "client", "Client"


STAFF_ROLES = frozenset({Role.PARTNER, Role.MANAGER, Role.STAFF})
ELEVATED_ROLES = frozenset({Role.PARTNER, Role.MANAGER})

# Rank orders the practice roles for who may administer whom.
ROLE_RANK = {
    Role.PARTNER: 3,
    Role.MANAGER: 2,
    Role.STAFF: 1,
    Role.CLIENT: 0,
}


def may_manage(actor_role: str, target_role: str) -> bool:
    """True when ``actor_role`` may invite, promote, demote or deactivate someone
    at ``target_role``.

    A partner administers everyone, including another partner — a departed
    partner has to be removable by someone. Every other role only manages roles
    it strictly outranks. Two escalation paths this closes:

    * a staff member promoting any account (their own or a colleague's) to
      partner in one request;
    * a staff member inviting a manager to an address they control, accepting
      the invitation, and signing in with more rights than they hold.

    Self-administration is refused separately by the caller; the legitimate
    self-service actions are the password, passkey and recovery endpoints.
    """
    if actor_role == Role.PARTNER:
        return True
    return ROLE_RANK.get(actor_role, -1) > ROLE_RANK.get(target_role, -1)


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _normalised_email(self, email: str) -> str:
        if not email:
            raise ValueError("An email address is required.")
        return self.normalize_email(email).strip().lower()

    def create_user(self, email, name="", password=None, **extra):
        user = self.model(email=self._normalised_email(email), name=name, **extra)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, name="", password=None, **extra):
        extra.setdefault("role", Role.PARTNER)
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        user = self.create_user(email, name=name, password=password, **extra)
        user.email_verified_at = timezone.now()
        user.save(using=self._db, update_fields=["email_verified_at"])
        return user


class User(AbstractBaseUser, PermissionsMixin):
    """Portal identity. Invite-only: there is no public self-signup."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=120)
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.CLIENT)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(
        default=False, help_text="Access to the Django admin. Portal roles are separate."
    )
    email_verified_at = models.DateTimeField(null=True, blank=True)
    failed_attempts = models.PositiveIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    mfa_enabled = models.BooleanField(
        default=False, help_text="True once a confirmed TOTP device or passkey exists."
    )
    # Fernet-encrypted at the application layer. Never serialised.
    totp_secret_encrypted = models.TextField(blank=True, default="")
    totp_confirmed = models.BooleanField(default=False)
    totp_last_step = models.BigIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name"]

    class Meta:
        ordering = ["email"]
        indexes = [models.Index(fields=["role", "is_active"])]

    def save(self, *args, **kwargs):
        if self.email:
            self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.email

    # --- encryption of the TOTP secret -------------------------------------
    @property
    def totp_secret(self) -> str:
        if not self.totp_secret_encrypted:
            return ""
        return encryption.decrypt_text(self.totp_secret_encrypted)

    @totp_secret.setter
    def totp_secret(self, value: str) -> None:
        self.totp_secret_encrypted = encryption.encrypt_text(value) if value else ""

    # --- role helpers -------------------------------------------------------
    @property
    def is_staff_role(self) -> bool:
        return self.role in STAFF_ROLES

    @property
    def is_client(self) -> bool:
        return self.role == Role.CLIENT

    @property
    def is_partner(self) -> bool:
        return self.role == Role.PARTNER

    @property
    def is_elevated(self) -> bool:
        return self.role in ELEVATED_ROLES

    @property
    def has_mfa(self) -> bool:
        """Whether a confirmed second factor actually exists.

        Deliberately derived from the factors themselves rather than the cached
        ``mfa_enabled`` flag: a drift between the two routed a staff account
        with a confirmed authenticator to the bootstrap session (or let a
        factor-less account past the login gate). ``mfa_enabled`` stays as a
        denormalised mirror maintained by ``refresh_mfa_enabled``.
        """
        return bool(self.totp_confirmed or self.passkeys.exists())

    @property
    def is_locked(self) -> bool:
        return bool(self.locked_until and self.locked_until > timezone.now())

    @property
    def is_email_verified(self) -> bool:
        return self.email_verified_at is not None

    def refresh_mfa_enabled(self) -> bool:
        enabled = self.totp_confirmed or self.passkeys.exists()
        if enabled != self.mfa_enabled:
            self.mfa_enabled = enabled
            self.save(update_fields=["mfa_enabled"])
        return enabled


class AccountToken(models.Model):
    """Single-use, expiring token for invite, email verification and reset.

    Only a SHA-256 hash of the token is stored. The raw value is sent once, in
    email, and never logged.
    """

    class Kind(models.TextChoices):
        INVITE = "invite", "Invitation"
        VERIFY = "verify", "Email verification"
        RESET = "reset", "Password reset"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="tokens")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.SET_NULL, related_name="issued_tokens"
    )

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "kind", "used_at"])]

    @property
    def is_expired(self) -> bool:
        return self.expires_at <= timezone.now()

    @property
    def is_valid(self) -> bool:
        return self.used_at is None and not self.is_expired


class Passkey(models.Model):
    """A registered WebAuthn credential (py_webauthn)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="passkeys")
    credential_id = models.TextField(unique=True)
    public_key = models.BinaryField()
    sign_count = models.PositiveBigIntegerField(default=0)
    transports = models.CharField(max_length=120, blank=True, default="")
    label = models.CharField(max_length=80, default="Passkey")
    aaguid = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.label} for {self.user.email}"


class RecoveryCode(models.Model):
    """A one-time MFA recovery code. Only a SHA-256 digest is stored.

    The codes are 80-bit random values from ``secrets``, so a deliberately slow
    password hash adds no security and cost seconds per code on enrolment.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="recovery_codes")
    code_hash = models.CharField(max_length=256)
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["id"]

    @property
    def is_used(self) -> bool:
        return self.used_at is not None
