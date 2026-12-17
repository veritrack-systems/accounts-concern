from django.contrib import admin

from .models import Document, DocumentRequestItem


class DocumentAdmin(admin.ModelAdmin):
    exclude = ("storage_key", "wrapped_key")

    def has_add_permission(self, request):
        return False


admin.site.register(Document, DocumentAdmin)
admin.site.register(DocumentRequestItem)
