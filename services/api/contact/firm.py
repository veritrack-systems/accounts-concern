import re
from functools import lru_cache
from pathlib import Path

FIRM_PATH = Path(__file__).resolve().parents[3] / "apps" / "web" / "config" / "firm.ts"
_KEYS = ("name", "email", "phone", "phoneE164", "tagline")


@lru_cache(maxsize=1)
def load_firm() -> dict[str, str]:
    source = FIRM_PATH.read_text(encoding="utf-8")
    values: dict[str, str] = {}
    for key in _KEYS:
        match = re.search(rf'{key}:\s*"([^"]*)"', source)
        if not match:
            raise RuntimeError(f"firm.ts is missing {key}")
        values[key] = match.group(1)
    return values


def firm_email() -> str:
    return load_firm()["email"]
