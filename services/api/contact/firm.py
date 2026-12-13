from functools import lru_cache

from config.firm import load_firm as _load_firm


@lru_cache(maxsize=1)
def load_firm() -> dict[str, str]:
    return _load_firm()


def firm_email() -> str:
    return load_firm()["email"]
