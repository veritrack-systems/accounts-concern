from django.contrib import admin

from .models import TaxRule


@admin.register(TaxRule)
class TaxRuleAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "rate", "basis", "effective_from", "effective_to", "active")
    list_filter = ("active", "code", "effective_from")
    search_fields = ("name", "code", "basis", "notes")
    date_hierarchy = "effective_from"
