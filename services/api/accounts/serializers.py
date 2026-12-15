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


class TotpEnrollSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=10)


class RecoveryCodeSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=32)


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
