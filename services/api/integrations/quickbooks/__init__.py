from integrations.base import AccountingConnector


class QuickBooksConnector(AccountingConnector):
    provider = "qbo"

    def authorize_url(self, state: str) -> str:
        raise NotImplementedError("QuickBooks Online is not connected in this phase.")

    def exchange_code(self, code: str):
        raise NotImplementedError("QuickBooks Online is not connected in this phase.")

    def refresh(self, refresh_token: str):
        raise NotImplementedError("QuickBooks Online is not connected in this phase.")

    def fetch_report(self, kind: str, period_start, period_end):
        raise NotImplementedError("QuickBooks Online is not connected in this phase.")

    def list_accounts(self):
        raise NotImplementedError("QuickBooks Online is not connected in this phase.")
