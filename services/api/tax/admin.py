"""Tax-rule admin. Every create, change and delete is audited with the actor."""

from django.contrib import admin

from audit.models import AuditAction
from audit.services import record

from .models import TaxRule


@admin.register(TaxRule)
class TaxRuleAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "rate", "basis", "effective_from", "effective_to", "active")
    list_filter = ("active", "code", "effective_from")
    search_fields = ("name", "code", "basis", "notes")
    date_hierarchy = "effective_from"

    def _metadata(self, obj: TaxRule, changed_from: dict | None = None) -> dict:
        data = {
            "name": obj.name,
            "rule_code": obj.code,
            "active": obj.active,
            "effective_from": obj.effective_from.isoformat() if obj.effective_from else "",
            "effective_to": obj.effective_to.isoformat() if obj.effective_to else "",
        }
        if changed_from:
            data["previous"] = changed_from
        return data

    def save_model(self, request, obj, form, change):
        previous = None
        if change:
            old = TaxRule.objects.filter(pk=obj.pk).first()
            if old is not None:
                previous = {
                    "rate": str(old.rate) if old.rate is not None else None,
                    "active": old.active,
                    "effective_from": old.effective_from.isoformat(),
                    "effective_to": old.effective_to.isoformat() if old.effective_to else None,
                }
        super().save_model(request, obj, form, change)
        record(
            action=AuditAction.TAX_RULE_UPDATED if change else AuditAction.TAX_RULE_CREATED,
            request=request,
            actor=request.user,
            object_type="tax_rule",
            object_id=obj.pk,
            metadata=self._metadata(obj, previous),
        )

    def delete_model(self, request, obj):
        metadata = self._metadata(obj)
        pk = obj.pk
        super().delete_model(request, obj)
        record(
            action=AuditAction.TAX_RULE_DELETED,
            request=request,
            actor=request.user,
            object_type="tax_rule",
            object_id=pk,
            metadata=metadata,
        )

    def delete_queryset(self, request, queryset):
        rows = list(queryset)
        super().delete_queryset(request, queryset)
        for obj in rows:
            record(
                action=AuditAction.TAX_RULE_DELETED,
                request=request,
                actor=request.user,
                object_type="tax_rule",
                object_id=obj.pk,
                metadata=self._metadata(obj),
            )
