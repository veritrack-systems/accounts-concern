from abc import ABC, abstractmethod
from collections.abc import Mapping
from datetime import date
from urllib.parse import urlparse


class ConnectorError(Exception):
    pass


PROVIDER_HOSTS: dict[str, tuple[str, ...]] = {
    "qbo": (
        "oauth.platform.intuit.com",
        "quickbooks.api.intuit.com",
        "sandbox-quickbooks.api.intuit.com",
    ),
    "xero": ("login.xero.com", "api.xero.com", "identity.xero.com"),
    "sage": ("id.sage.com", "api.accounting.sage.com"),
}


def assert_allowed_host(url: str, provider: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.username or parsed.password:
        raise ConnectorError(f"URL must use HTTPS for {provider}.")
    try:
        if parsed.port not in (None, 443):
            raise ConnectorError(f"Port is not allow-listed for {provider}.")
    except ValueError as exc:
        raise ConnectorError(f"Port is not valid for {provider}.") from exc
    host = parsed.hostname
    allowed = PROVIDER_HOSTS.get(provider, ())
    if host not in allowed:
        raise ConnectorError(f"Host is not allow-listed for {provider}.")
    return host or ""


class AccountingConnector(ABC):
    """Provider-neutral accounting connection. Implementations arrive in a later phase."""

    provider: str

    @abstractmethod
    def authorize_url(self, state: str) -> str: ...

    @abstractmethod
    def exchange_code(self, code: str) -> Mapping[str, object]: ...

    @abstractmethod
    def refresh(self, refresh_token: str) -> Mapping[str, object]: ...

    @abstractmethod
    def fetch_report(
        self, kind: str, period_start: date, period_end: date
    ) -> Mapping[str, object]: ...

    @abstractmethod
    def list_accounts(self) -> list[Mapping[str, object]]: ...
