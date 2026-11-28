from datetime import date

import pytest

from integrations.base import AccountingConnector, ConnectorError, assert_allowed_host
from integrations.csv import CsvConnector
from integrations.quickbooks import QuickBooksConnector
from integrations.xero import XeroConnector


def test_connectors_are_not_implemented_yet():
    for connector in (QuickBooksConnector(), XeroConnector(), CsvConnector()):
        assert isinstance(connector, AccountingConnector)
        with pytest.raises(NotImplementedError):
            connector.authorize_url("state")
        with pytest.raises(NotImplementedError):
            connector.fetch_report("PL", date(2026, 1, 1), date(2026, 12, 31))


def test_provider_hosts_are_allow_listed():
    assert assert_allowed_host("https://quickbooks.api.intuit.com/v3/company", "qbo") == (
        "quickbooks.api.intuit.com"
    )
    with pytest.raises(ConnectorError):
        assert_allowed_host("https://untrusted.invalid/v3/company", "qbo")
