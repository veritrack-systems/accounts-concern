from integrations.base import AccountingConnector


class XeroConnector(AccountingConnector):
    provider = "xero"

    def authorize_url(self, state: str) -> str:
        raise NotImplementedError("Xero is not connected in this phase.")

    def exchange_code(self, code: str):
        raise NotImplementedError("Xero is not connected in this phase.")

    def refresh(self, refresh_token: str):
        raise NotImplementedError("Xero is not connected in this phase.")

    def fetch_report(self, kind: str, period_start, period_end):
        raise NotImplementedError("Xero is not connected in this phase.")

    def list_accounts(self):
        raise NotImplementedError("Xero is not connected in this phase.")
