from datetime import date
from decimal import Decimal

from django.db import migrations

EFFECTIVE_FROM = date(2026, 1, 1)
VERIFY = "Verify against current GRA guidance before activation."
RULES = (
    ("vat", "Standard VAT", Decimal("15"), "Taxable value", VERIFY),
    ("nhil", "National Health Insurance Levy (NHIL)", Decimal("2.5"), "Taxable value", VERIFY),
    ("getfund", "GETFund levy", Decimal("2.5"), "Taxable value", VERIFY),
    (
        "covid-19-levy",
        "COVID-19 Health Recovery Levy",
        None,
        "No applicable basis after abolition",
        f"{VERIFY} GRA announced abolition from 1 January 2026.",
    ),
)


def seed(apps, schema_editor):
    manager = apps.get_model("tax", "TaxRule").objects.using(schema_editor.connection.alias)
    manager.bulk_create(
        [
            manager.model(
                code=code,
                name=name,
                rate=rate,
                basis=basis,
                notes=notes,
                effective_from=EFFECTIVE_FROM,
                active=False,
            )
            for code, name, rate, basis, notes in RULES
        ]
    )


def unseed(apps, schema_editor):
    apps.get_model("tax", "TaxRule").objects.using(schema_editor.connection.alias).filter(
        code__in=[code for code, *_ in RULES],
        effective_from=EFFECTIVE_FROM,
    ).delete()


class Migration(migrations.Migration):
    dependencies = [("tax", "0001_initial")]
    operations = [migrations.RunPython(seed, unseed)]
