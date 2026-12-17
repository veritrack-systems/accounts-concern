import uuid

from django.conf import settings
from django.db import models

from accounts.models import Role


class ActorRole(models.TextChoices):
    """Actor role recorded on an audit row. Kept as text so the log survives
    a user being deleted or a role being changed later."""

    PARTNER = Role.PARTNER.value, "Partner"
    MANAGER = Role.MANAGER.value, "Manager"
    STAFF = Role.STAFF.value, "Staff"
    CLIENT = Role.CLIENT.value, "Client"
    SYSTEM = "system", "System"
    ANONYMOUS = "anonymous", "Anonymous"


class AuditAction(models.TextChoices):
    LOGIN_SUCCEEDED = "login.succeeded", "Login succeeded"
    LOGIN_FAILED = "login.failed", "Login failed"
    LOGIN_LOCKED = "login.locked", "Account locked"
    LOGIN_UNLOCKED = "login.unlocked", "Account unlocked"
    LOGOUT = "logout", "Logout"
    SESSION_ROTATED = "session.rotated", "Session rotated"
    MFA_ENROLLED = "mfa.enrolled", "MFA enrolled"
    MFA_VERIFIED = "mfa.verified", "MFA verified"
    MFA_FAILED = "mfa.failed", "MFA failed"
    MFA_DISABLED = "mfa.disabled", "MFA disabled"
    RECOVERY_CODE_USED = "mfa.recovery_used", "Recovery code used"
    RECOVERY_CODES_REGENERATED = "mfa.recovery_regenerated", "Recovery codes regenerated"
    PASSKEY_ADDED = "passkey.added", "Passkey added"
    PASSKEY_REMOVED = "passkey.removed", "Passkey removed"
    PASSKEY_LOGIN = "passkey.login", "Passkey login"
    PASSWORD_CHANGED = "password.changed", "Password changed"
    PASSWORD_RESET_REQUESTED = "password.reset_requested", "Password reset requested"
    PASSWORD_RESET_COMPLETED = "password.reset_completed", "Password reset completed"
    EMAIL_VERIFIED = "email.verified", "Email verified"
    USER_INVITED = "user.invited", "User invited"
    USER_ACTIVATED = "user.activated", "User activated"
    USER_DEACTIVATED = "user.deactivated", "User deactivated"
    USER_PERMISSIONS_CHANGED = "user.permissions_changed", "Permissions changed"
    MEMBERSHIP_GRANTED = "membership.granted", "Client membership granted"
    MEMBERSHIP_REVOKED = "membership.revoked", "Client membership revoked"
    CLIENT_ASSIGNMENT_CHANGED = "client.assignment_changed", "Client assignment changed"
    CLIENT_CREATED = "client.created", "Client created"
    CLIENT_UPDATED = "client.updated", "Client updated"
    DOCUMENT_UPLOADED = "document.uploaded", "Document uploaded"
    DOCUMENT_VIEWED = "document.viewed", "Document viewed"
    DOCUMENT_DOWNLOADED = "document.downloaded", "Document downloaded"
    DOCUMENT_VERSION_ADDED = "document.version_added", "Document version added"
    DOCUMENT_DELETED = "document.deleted", "Document deleted"
    DOCUMENT_REQUESTED = "document.requested", "Document requested"
    DOCUMENT_REQUEST_FULFILLED = "document.request_fulfilled", "Document request fulfilled"
    CLIENT_REQUEST_UPDATED = "client_request.updated", "Client request updated"
    MESSAGE_SENT = "message.sent", "Message sent"
    THREAD_CREATED = "thread.created", "Thread created"
    THREAD_READ = "thread.read", "Thread read"
    TASK_CREATED = "task.created", "Task created"
    TASK_UPDATED = "task.updated", "Task updated"
    APPOINTMENT_CREATED = "appointment.created", "Appointment created"
    APPOINTMENT_UPDATED = "appointment.updated", "Appointment updated"
    APPOINTMENT_CANCELLED = "appointment.cancelled", "Appointment cancelled"
    TAX_RULE_CREATED = "tax_rule.created", "Tax rule created"
    TAX_RULE_UPDATED = "tax_rule.updated", "Tax rule updated"
    TAX_RULE_DELETED = "tax_rule.deleted", "Tax rule deleted"
    AUDIT_EXPORTED = "audit.exported", "Audit log exported"


class AuditLog(models.Model):
    """Append-only security log.

    UPDATE and DELETE are rejected by a PostgreSQL trigger installed in the
    ``audit`` migration. The model is also protected here so an accidental
    ``save()`` or ``delete()`` fails before it reaches the database.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    # No database foreign key: the actor is snapshotted in actor_email and
    # actor_role, and the append-only trigger forbids the ON DELETE SET NULL
    # UPDATE. db_constraint=False keeps the relation usable without letting a
    # user deletion rewrite an audit row.
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.DO_NOTHING,
        db_constraint=False,
        related_name="audit_events",
    )
    actor_email = models.CharField(max_length=254, blank=True, default="")
    actor_role = models.CharField(
        max_length=16, choices=ActorRole.choices, default=ActorRole.ANONYMOUS
    )
    action = models.CharField(max_length=64, choices=AuditAction.choices, db_index=True)
    object_type = models.CharField(max_length=64, blank=True, default="")
    object_id = models.CharField(max_length=64, blank=True, default="")
    # Same reasoning as the actor. The client id stays on the row for filtering.
    client = models.ForeignKey(
        "clients.Client",
        null=True,
        blank=True,
        on_delete=models.DO_NOTHING,
        db_constraint=False,
        related_name="audit_events",
    )
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    user_agent = models.CharField(max_length=300, blank=True, default="")
    # Never store secrets, tokens, document contents, TINs or figures here.
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["action", "created_at"]),
            models.Index(fields=["client", "created_at"]),
            models.Index(fields=["actor", "created_at"]),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValueError("Audit rows are append-only and cannot be updated.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValueError("Audit rows are append-only and cannot be deleted.")

    def __str__(self):
        return f"{self.created_at:%Y-%m-%d %H:%M:%S} {self.action}"
