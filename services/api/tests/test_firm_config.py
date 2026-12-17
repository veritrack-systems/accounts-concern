"""config/firm.py resolves apps/web/config/firm.ts, with an override and a clear error."""

import pytest

from config import firm


def test_load_firm_reads_the_repository_file():
    values = firm.load_firm()
    assert values["name"]
    assert "@" in values["email"]


def test_firm_path_uses_the_environment_override(monkeypatch, tmp_path):
    custom = tmp_path / "firm.ts"
    custom.write_text(
        'export const firm = {\n'
        '  name: "Test Firm",\n'
        '  tagline: "Tagline",\n'
        '  email: "hello@example.test",\n'
        '  consultationsEmail: "hello@example.test",\n'
        '  supportEmail: "support@example.test",\n'
        '  phone: "000",\n'
        '  phoneE164: "+000",\n'
        '  url: "https://example.test",\n'
        '};\n',
        encoding="utf-8",
    )
    monkeypatch.setenv("FIRM_CONFIG_PATH", str(custom))
    firm._load_firm_from.cache_clear()
    try:
        assert firm.firm_path() == custom
        assert firm.load_firm()["name"] == "Test Firm"
    finally:
        firm._load_firm_from.cache_clear()


def test_missing_file_names_firm_config_path(monkeypatch, tmp_path):
    monkeypatch.setenv("FIRM_CONFIG_PATH", str(tmp_path / "missing.ts"))
    firm._load_firm_from.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="FIRM_CONFIG_PATH"):
            firm.load_firm()
    finally:
        firm._load_firm_from.cache_clear()
