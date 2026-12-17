import uuid

from django.conf import settings
from django.db import models

from config import encryption


def encrypt_optional(value: str) -> str:
    return encryption.encrypt_text(value) if value else ""


def decrypt_optional(value: str) -> str:
    return encryption.decrypt_text(value) if value else ""


class Client(models.Model):
    class Type(models.TextChoices):
        INDIVIDUAL = "individual", "Individual"
        COMPANY = "company", "Company"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        INACTIVE = "inactive", "Inactive"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    display_name = models.CharField(max_length=160)
    type = models.CharField(max_length=16, choices=Type.choices, default=Type.COMPANY)
    tin = models.CharField(max_length=40, blank=True, default="")
    # Fernet-encrypted at the application layer.
    ghana_card_encrypted = models.TextField(blank=True, default="")
    assigned_manager = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="managed_clients",
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.ACTIVE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_name"]
        indexes = [
            models.Index(fields=["assigned_manager"], name="clients_client_manager_idx")
        ]

    def __str__(self):
        return self.display_name

    @property
    def ghana_card(self) -> str:
        return decrypt_optional(self.ghana_card_encrypted)

    @ghana_card.setter
    def ghana_card(self, value: str) -> None:
        self.ghana_card_encrypted = encrypt_optional(value)


class ClientCompany(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="companies")
    legal_name = models.CharField(max_length=200)
    reg_no = models.CharField(max_length=60, blank=True, default="")
    tin = models.CharField(max_length=40, blank=True, default="")
    vat_no = models.CharField(max_length=40, blank=True, default="")
    year_end = models.CharField(max_length=5, blank=True, default="")  # MM-DD
    industry = models.CharField(max_length=120, blank=True, default="")
    currency = models.CharField(max_length=3, default="GHS")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["legal_name"]
        verbose_name_plural = "client companies"
        constraints = [
            models.UniqueConstraint(
                fields=["client", "legal_name"], name="client_company_unique_legal_name"
            )
        ]

    def __str__(self):
        return self.legal_name


class ClientMembership(models.Model):
    """A user's access to one client. A user may hold several memberships."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="client_memberships"
    )
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="memberships")
    can_upload = models.BooleanField(default=True)
    can_message = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["client__display_name"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "client"], name="membership_unique_user_client"
            )
        ]

    def __str__(self):
        return f"{self.user.email} → {self.client.display_name}"


class StaffAssignment(models.Model):
    """A staff member's explicit assignment to a client.

    Partners see every client. Managers and staff see clients they are
    assigned to, or the client they manage.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="staff_assignments"
    )
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="staff_assignments")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "client"], name="assignment_unique_user_client"
            )
        ]

    def __str__(self):
        return f"{self.user.email} ⇒ {self.client.display_name}"


class ClientRequest(models.Model):
    """A document or information request the firm raises for a client."""

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        FULFILLED = "fulfilled", "Fulfilled"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="requests")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    due_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title
