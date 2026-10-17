from integrations.base import AccountingConnector


class CsvConnector(AccountingConnector):
    """Trial-balance import. Parsing arrives with the year-end tools."""

    provider = "csv"

    def authorize_url(self, state: str) -> str:
        raise NotImplementedError("CSV import does not use OAuth.")

    def exchange_code(self, code: str):
        raise NotImplementedError("CSV import does not use OAuth.")

    def refresh(self, refresh_token: str):
        raise NotImplementedError("CSV import does not use OAuth.")

    def fetch_report(self, kind: str, period_start, period_end):
        raise NotImplementedError("CSV import is not available in this phase.")

    def list_accounts(self):
        raise NotImplementedError("CSV import is not available in this phase.")
