import re
from datetime import timedelta

from rest_framework import serializers

from contact.services import accra_today

PHONE = re.compile(r"^[0-9+().\-\s]{7,30}$")
TOPICS = [
    ("accounting", "Accounting"),
    ("bookkeeping", "Bookkeeping"),
    ("final-accounts", "Final accounts"),
    ("tax", "Tax"),
    ("payroll", "Payroll"),
    ("audit", "Audit"),
    ("internal-audit", "Internal audit outsourcing"),
    ("advisory", "Advisory"),
    ("other", "Other"),
]
MODES = [("in-person", "In person"), ("video", "Video")]


class SpamMixin(serializers.Serializer):
    consent = serializers.BooleanField()
    companyWebsite = serializers.CharField(required=False, allow_blank=True, max_length=200)
    turnstileToken = serializers.CharField(max_length=4096)

    def validate_consent(self, value: bool) -> bool:
        if value is not True:
            raise serializers.ValidationError("Consent is required.")
        return value


def _clean_name(value: str) -> str:
    if any(ord(char) < 32 for char in value):
        raise serializers.ValidationError("Enter your name.")
    return value


class ContactSerializer(SpamMixin):
    name = serializers.CharField(
        min_length=2,
        max_length=120,
        error_messages={
            "required": "Enter your name.",
            "blank": "Enter your name.",
            "min_length": "Enter your name.",
        },
    )
    email = serializers.EmailField(
        max_length=254,
        error_messages={
            "required": "Enter your email address.",
            "blank": "Enter your email address.",
            "invalid": "Enter a valid email address.",
        },
    )
    phone = serializers.CharField(required=False, allow_blank=True, max_length=30)
    message = serializers.CharField(
        min_length=20,
        max_length=5000,
        error_messages={
            "required": "Write at least a sentence so we know how to help.",
            "blank": "Write at least a sentence so we know how to help.",
            "min_length": "Write at least a sentence so we know how to help.",
        },
    )

    def validate_name(self, value: str) -> str:
        return _clean_name(value)

    def validate_email(self, value: str) -> str:
        return value.strip().lower()

    def validate_phone(self, value: str) -> str:
        if value and not PHONE.fullmatch(value):
            raise serializers.ValidationError("Enter a valid phone number.")
        return value

    def validate_message(self, value: str) -> str:
        if len(value.strip()) < 20:
            raise serializers.ValidationError("Write at least a sentence so we know how to help.")
        return value.strip()


class BookingSerializer(SpamMixin):
    name = serializers.CharField(min_length=2, max_length=120)
    email = serializers.EmailField(max_length=254)
    phone = serializers.CharField(
        min_length=7,
        max_length=30,
        error_messages={
            "required": "Enter your phone number.",
            "blank": "Enter your phone number.",
            "min_length": "Enter your phone number.",
        },
    )
    preferredDate = serializers.DateField(input_formats=["%Y-%m-%d"])
    mode = serializers.ChoiceField(choices=MODES)
    topic = serializers.ChoiceField(choices=TOPICS)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)

    def validate_name(self, value: str) -> str:
        return _clean_name(value)

    def validate_email(self, value: str) -> str:
        return value.strip().lower()

    def validate_phone(self, value: str) -> str:
        if not PHONE.fullmatch(value):
            raise serializers.ValidationError("Enter a valid phone number.")
        return value

    def validate_preferredDate(self, value):
        today = accra_today()
        if value < today:
            raise serializers.ValidationError("Choose today or a later date.")
        if value > today + timedelta(days=365):
            raise serializers.ValidationError("Choose a date within the next year.")
        return value
