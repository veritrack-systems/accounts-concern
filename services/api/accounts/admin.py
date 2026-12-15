from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import AccountToken, Passkey, RecoveryCode, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    ordering = ("email",)
    list_display = ("email", "name", "role", "is_active", "mfa_enabled", "locked_until")
    list_filter = ("role", "is_active", "mfa_enabled")
    search_fields = ("email", "name")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Profile", {"fields": ("name", "role", "is_active", "is_staff", "is_superuser")}),
        (
            "Security",
            {"fields": ("mfa_enabled", "totp_confirmed", "locked_until", "failed_attempts")},
        ),
        ("Permissions", {"fields": ("groups", "user_permissions")}),
        ("Dates", {"fields": ("last_login", "email_verified_at")}),
    )
    add_fieldsets = (
        (
            None,
            {"classes": ("wide",), "fields": ("email", "name", "role", "password1", "password2")},
        ),
    )


@admin.register(Passkey)
class PasskeyAdmin(admin.ModelAdmin):
    list_display = ("label", "user", "created_at", "last_used_at")
    search_fields = ("user__email", "label")


@admin.register(AccountToken)
class AccountTokenAdmin(admin.ModelAdmin):
    list_display = ("user", "kind", "expires_at", "used_at")
    readonly_fields = ("token_hash",)


admin.site.register(RecoveryCode)
