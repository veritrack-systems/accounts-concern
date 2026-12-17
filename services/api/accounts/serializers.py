from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Role, User


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(trim_whitespace=False)

    def validate_email(self, value: str) -> str:
        return value.strip().lower()


class SetPasswordSerializer(serializers.Serializer):
    token = serializers.CharField()
    password = serializers.CharField(trim_whitespace=False)

    def validate(self, attrs):
        try:
            validate_password(attrs["password"])
        except DjangoValidationError as error:
            raise serializers.ValidationError({"password": list(error.messages)}) from error
        return attrs


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value: str) -> str:
        return value.strip().lower()


class PasswordChangeSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False)

    def validate_new_password(self, value: str) -> str:
        try:
            validate_password(value)
        except DjangoValidationError as error:
            raise serializers.ValidationError(list(error.messages)) from error
        return value


class TotpEnrollSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=10)


class RecoveryCodeSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=32)


class CurrentPasswordSerializer(serializers.Serializer):
    """Step-up re-authentication body for second-factor changes.

    ``required=False`` here is deliberate: an absent password is treated the
    same as a wrong one by the view, so both answer with the single clear
    message "Enter your current password." instead of a field error envelope.
    """

    password = serializers.CharField(
        trim_whitespace=False, required=False, allow_blank=True, max_length=256
    )


class PasskeyRegisterStartSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=80, required=False, allow_blank=True)


class PasskeyRegisterFinishSerializer(serializers.Serializer):
    credential = serializers.JSONField()
    label = serializers.CharField(max_length=80, required=False, allow_blank=True)


class PasskeyLoginStartSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False, allow_blank=True)


class PasskeyLoginFinishSerializer(serializers.Serializer):
    credential = serializers.JSONField()


class UserSerializer(serializers.ModelSerializer):
    is_locked = serializers.BooleanField(read_only=True)
    is_email_verified = serializers.BooleanField(read_only=True)
    has_mfa = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "name",
            "role",
            "is_active",
            "is_email_verified",
            "has_mfa",
            "is_locked",
            "last_login",
        )
        read_only_fields = ("id", "last_login", "is_email_verified", "has_mfa", "is_locked")


class InviteSerializer(serializers.Serializer):
    email = serializers.EmailField()
    name = serializers.CharField(max_length=120)
    # PARTNER is listed so the view's "only a partner can invite a partner"
    # check is reachable; otherwise the field rejected it before that ran.
    role = serializers.ChoiceField(
        choices=[Role.PARTNER, Role.MANAGER, Role.STAFF, Role.CLIENT]
    )

    def validate_email(self, value: str) -> str:
        value = value.strip().lower()
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value


class UserUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("name", "role", "is_active")
