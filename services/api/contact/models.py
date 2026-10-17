import uuid

from django.db import models


class Enquiry(models.Model):
    class Kind(models.TextChoices):
        CONTACT = "contact", "Contact"
        BOOKING = "booking", "Booking"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=16, choices=Kind.choices)
    name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=30, blank=True)
    message = models.TextField(blank=True)
    preferred_date = models.DateField(null=True, blank=True)
    mode = models.CharField(max_length=16, blank=True)
    topic = models.CharField(max_length=32, blank=True)
    ip_hash = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["kind", "created_at"])]


class RateHit(models.Model):
    scope = models.CharField(max_length=32)
    ip_hash = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=["scope", "ip_hash", "created_at"])]
