from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.contrib import admin
from django.core.exceptions import ValidationError
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.urls import reverse

from tax.admin import TaxRuleAdmin
from tax.models import TaxRule


def make_rule(**overrides):
    fields = {
        "name": "Test levy",
        "code": "test-levy",
        "rate": Decimal("7.125"),
        "basis": "Taxable value",
        "effective_from": date(2026, 1, 1),
    }
    return TaxRule(**(fields | overrides))


@pytest.mark.django_db
def test_model_stores_decimal_and_has_admin_registration():
    rule = make_rule()
    rule.full_clean()
    rule.save()
    rule.refresh_from_db()
    assert rule.rate == Decimal("7.125")
    assert rule.effective_to is None
    assert isinstance(admin.site.get_model_admin(TaxRule), TaxRuleAdmin)
    assert "rate" in admin.site.get_model_admin(TaxRule).list_display


@pytest.mark.parametrize(
    ("overrides", "field"),
    [
        ({"effective_to": date(2025, 12, 31)}, "effective_to"),
        ({"active": True, "rate": None}, "rate"),
        ({"rate": Decimal("-1")}, "rate"),
        ({"rate": Decimal("100.0001")}, "rate"),
    ],
)
@pytest.mark.django_db
def test_model_validation(overrides, field):
    with pytest.raises(ValidationError) as error:
        make_rule(**overrides).full_clean()
    assert field in error.value.message_dict


@pytest.mark.django_db(transaction=True)
def test_seed_migration_is_reversible():
    before = ("tax", "0001_initial")
    after = ("tax", "0002_seed_calendar_tax_rules")
    executor = MigrationExecutor(connection)
    try:
        executor.migrate([before])
        assert not TaxRule.objects.exists()
        make_rule().save()
        executor = MigrationExecutor(connection)
        executor.migrate([after])
        seeded = TaxRule.objects.exclude(code="test-levy")
        assert dict(seeded.values_list("code", "rate")) == {
            "vat": Decimal("15"),
            "nhil": Decimal("2.5"),
            "getfund": Decimal("2.5"),
            "covid-19-levy": None,
        }
        assert all(
            not rule.active and "Verify against current GRA guidance" in rule.notes
            for rule in seeded
        )
        executor = MigrationExecutor(connection)
        executor.migrate([before])
        assert list(TaxRule.objects.values_list("code", flat=True)) == ["test-levy"]
    finally:
        TaxRule.objects.filter(code="test-levy").delete()
        MigrationExecutor(connection).migrate([after])


@pytest.mark.django_db
def test_calendar_returns_only_active_current_supported_rates(client, monkeypatch):
    today = date(2026, 4, 1)
    monkeypatch.setattr("tax.views.timezone.localdate", lambda: today)
    older = today - timedelta(days=7)
    tomorrow = today + timedelta(days=1)
    url = reverse("calendar-tax-rules")

    assert client.get(url).json() == []
    TaxRule.objects.bulk_create([
        make_rule(code="vat", effective_from=older, active=True),
        make_rule(code="vat", effective_from=today, rate=Decimal("4.125"), active=True),
        make_rule(code="vat", effective_from=tomorrow, active=True),
        make_rule(code="nhil", effective_from=older, effective_to=older, active=True),
        make_rule(code="getfund", effective_from=older, effective_to=today, active=True),
        make_rule(effective_from=today, active=True),
    ])

    response = client.get(url)
    assert response.status_code == 200
    assert response.json() == [
        {"code": "getfund", "name": "Test levy", "rate": "7.1250", "basis": "Taxable value"},
        {"code": "vat", "name": "Test levy", "rate": "4.1250", "basis": "Taxable value"},
    ]
