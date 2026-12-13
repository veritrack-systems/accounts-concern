import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from clients.models import Client, ClientCompany
from config import encryption


class DocumentCategory(models.TextChoices):
    GENERAL = "general", "General"
    FINANCIAL_STATEMENTS = "financial-statements", "Financial statements"
    TAX = "tax", "Tax"
    PAYROLL = "payroll", "Payroll"
    CORRESPONDENCE = "correspondence", "Correspondence"
    IDENTITY = "identity", "Identity documents"
    OTHER = "other", "Other"


class Document(models.Model):
    """A private client file. The stored object is envelope-encrypted.

    ``storage_key`` names the encrypted object in private storage. The object
    key used to encrypt it is itself encrypted with the environment
    ``FIELD_ENCRYPTION_KEY`` and stored in ``wrapped_key``.
    """

    class Visibility(models.TextChoices):
        CLIENT = "client", "Client and staff"
        STAFF = "staff", "Staff only"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    client = models.ForeignKey(Client, on_delete=models.CASCADE, related_name="documents")
    company = models.ForeignKey(
        ClientCompany, null=True, blank=True, on_delete=models.SET_NULL, related_name="documents"
    )
    folder = models.CharField(max_length=120, blank=True, default="")
    category = models.CharField(
        max_length=32, choices=DocumentCategory.choices, default=DocumentCategory.GENERAL
    )
    filename = models.CharField(max_length=255)
    storage_key = models.CharField(max_length=400, unique=True)
    content_type = models.CharField(max_length=120)
    size = models.PositiveBigIntegerField()
    sha256 = models.CharField(max_length=64)
    wrapped_key = models.TextField()
    version = models.PositiveIntegerField(default=1)
    previous = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="versions"
    )
    visibility = models.CharField(
        max_length=16, choices=Visibility.choices, default=Visibility.CLIENT
    )
    malware_scanned = models.BooleanField(default=False)
    scan_result = models.CharField(max_length=40, blank=True, default="")
    uploaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    retention_until = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["client", "category"]),
            models.Index(fields=["client", "created_at"]),
        ]

    def __str__(self):
        return self.filename

    @property
    def data_key(self) -> bytes:
        return encryption.decrypt_bytes(self.wrapped_key.encode("ascii"))

    @data_key.setter
    def data_key(self, value: bytes) -> None:
        self.wrapped_key = encryption.encrypt_bytes(value).decode("ascii")


class DocumentRequestItem(models.Model):
    """An item on a requested-documents checklist, tied to a client and its
    document."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    request = models.ForeignKey(
        "clients.ClientRequest", on_delete=models.CASCADE, related_name="items"
    )
    document = models.ForeignKey(
        Document, null=True, blank=True, on_delete=models.SET_NULL, related_name="request_items"
    )
    label = models.CharField(max_length=200)
    fulfilled_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    @property
    def is_fulfilled(self) -> bool:
        return self.fulfilled_at is not None

    def fulfil(self, document: Document) -> None:
        self.document = document
        self.fulfilled_at = timezone.now()
        self.save(update_fields=["document", "fulfilled_at"])
