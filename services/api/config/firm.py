"""Read the firm identity from its single source: apps/web/config/firm.ts.

The Python side never repeats the name or contact details. This parses the same
file the website imports so the API's email sender name, TOTP issuer and
calendar product id stay in step with the public identity.

The default path resolves from this file: ``services/api/config/firm.py``
walks up three parents to the repository root and reads
``apps/web/config/firm.ts``. On Render the native Python runtime clones the
whole repository and sets the working directory to ``services/api``, so that
path exists. An image that copies only ``services/api`` can point at the file
with ``FIRM_CONFIG_PATH`` instead.
"""

import os
import re
from functools import lru_cache
from pathlib import Path

REPO_FIRM_PATH = Path(__file__).resolve().parents[3] / "apps" / "web" / "config" / "firm.ts"

_KEYS = (
    "name",
    "tagline",
    "email",
    "consultationsEmail",
    "supportEmail",
    "phone",
    "phoneE164",
    "url",
)


def firm_path() -> Path:
    """Resolve the firm.ts location, allowing an explicit FIRM_CONFIG_PATH."""
    override = os.environ.get("FIRM_CONFIG_PATH", "").strip()
    return Path(override).expanduser() if override else REPO_FIRM_PATH


@lru_cache(maxsize=1)
def _load_firm_from(path: str) -> dict[str, str]:
    firm_file = Path(path)
    try:
        source = firm_file.read_text(encoding="utf-8")
    except OSError as error:
        raise RuntimeError(
            f"Cannot read the firm identity file at {firm_file}. The API parses "
            "apps/web/config/firm.ts from the repository checkout; set "
            "FIRM_CONFIG_PATH if it lives elsewhere."
        ) from error
    values: dict[str, str] = {}
    for key in _KEYS:
        match = re.search(rf'{key}:\s*"([^"]*)"', source)
        if not match:
            raise RuntimeError(f"firm.ts is missing {key} (read {firm_file})")
        values[key] = match.group(1)
    return values


def load_firm() -> dict[str, str]:
    return _load_firm_from(str(firm_path()))


# Kept for callers and docs that import the constant. Prefer firm_path().
FIRM_PATH = REPO_FIRM_PATH


def firm_name() -> str:
    return load_firm()["name"]
