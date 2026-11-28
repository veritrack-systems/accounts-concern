from rest_framework import serializers

from .models import TaxRule


class CalendarTaxRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaxRule
        fields = ("code", "name", "rate", "basis")
