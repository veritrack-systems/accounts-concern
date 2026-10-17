from django.contrib import admin

from contact.models import Enquiry


@admin.register(Enquiry)
class EnquiryAdmin(admin.ModelAdmin):
    list_display = ("created_at", "kind", "name", "email")
    list_filter = ("kind",)
    search_fields = ("name", "email")
    readonly_fields = (
        "id",
        "kind",
        "name",
        "email",
        "phone",
        "message",
        "preferred_date",
        "mode",
        "topic",
        "ip_hash",
        "created_at",
    )

    def has_add_permission(self, request):
        return False
