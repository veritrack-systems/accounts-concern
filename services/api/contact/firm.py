from functools import lru_cache

from config.firm import load_firm as _load_firm


@lru_cache(maxsize=1)
def load_firm() -> dict[str, str]:
    return _load_firm()


def enquiry_recipients() -> list[str]:
    """General website enquiries go to both public enquiry inboxes."""
    firm = load_firm()
    return [firm["email"], firm["consultationsEmail"]]


def consultation_recipients() -> list[str]:
    """Consultation requests go to the consultations inbox."""
    return [load_firm()["consultationsEmail"]]
