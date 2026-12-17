from django.contrib import admin

from .models import Document, DocumentRequestItem


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    """Keep storage credentials and encryption material out of the admin form.

    ``storage_key`` names a private object and ``wrapped_key`` is the encrypted
    data key; neither should be viewable or editable through the browser.
    """

    list_display = ("filename", "client", "category", "visibility", "version", "created_at")
    list_filter = ("category", "visibility")
    search_fields = ("filename",)
    exclude = ("storage_key", "wrapped_key")
    readonly_fields = (
        "id",
        "client",
        "company",
        "folder",
        "category",
        "filename",
        "content_type",
        "size",
        "sha256",
        "version",
        "previous",
        "visibility",
        "malware_scanned",
        "scan_result",
        "uploaded_by",
        "created_at",
        "retention_until",
    )

    def has_add_permission(self, request):
        return False


@admin.register(DocumentRequestItem)
class DocumentRequestItemAdmin(admin.ModelAdmin):
    list_display = ("label", "request", "document", "fulfilled_at")
    readonly_fields = ("id", "request", "document", "label", "fulfilled_at", "created_at")

    def has_add_permission(self, request):
        return False
