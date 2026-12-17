from django.contrib import admin

from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    """Read-only view of the append-only security log.

    The model and database trigger already reject writes; the admin has no add,
    change or delete path so an operator cannot even attempt one.
    """

    list_display = ("created_at", "actor_email", "actor_role", "action", "object_type")
    list_filter = ("action", "actor_role")
    search_fields = ("actor_email", "object_type", "object_id")
    readonly_fields = (
        "id",
        "created_at",
        "actor",
        "actor_email",
        "actor_role",
        "action",
        "object_type",
        "object_id",
        "client",
        "ip_hash",
        "user_agent",
        "metadata",
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
