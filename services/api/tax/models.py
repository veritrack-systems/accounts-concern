from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import F, Q


class TaxRule(models.Model):
    name = models.CharField(max_length=120)
    code = models.SlugField(
        max_length=40, help_text="Use the same code for later versions of a rule."
    )
    rate = models.DecimalField(
        max_digits=7,
        decimal_places=4,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("0")), MaxValueValidator(Decimal("100"))],
        help_text="Percentage points. Leave blank when no rate applies.",
    )
    basis = models.CharField(max_length=200, help_text="What the percentage is applied to.")
    effective_from = models.DateField()
    effective_to = models.DateField(
        null=True, blank=True, help_text="Inclusive. Leave blank for no end date."
    )
    active = models.BooleanField(default=False, help_text="Enable after verifying the rate.")
    notes = models.TextField(
        blank=True, help_text="Internal verification notes and source references."
    )

    class Meta:
        ordering = ["code", "-effective_from"]
        constraints = [
            models.UniqueConstraint(
                fields=["code", "effective_from"], name="tax_rule_unique_code_start"
            ),
            models.CheckConstraint(
                condition=Q(effective_to__isnull=True) | Q(effective_to__gte=F("effective_from")),
                name="tax_rule_end_on_or_after_start",
            ),
            models.CheckConstraint(
                condition=Q(active=False) | Q(rate__isnull=False),
                name="tax_rule_active_requires_rate",
            ),
            models.CheckConstraint(
                condition=Q(rate__isnull=True) | Q(rate__gte=0, rate__lte=100),
                name="tax_rule_percentage_range",
            ),
        ]

    def clean(self):
        errors = {}
        if self.effective_to and self.effective_from and self.effective_to < self.effective_from:
            errors["effective_to"] = "The end date must be on or after the start date."
        if self.active and self.rate is None:
            errors["rate"] = "Enter a verified rate before activating this rule."
        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return f"{self.name} ({self.code}, {self.effective_from})"
