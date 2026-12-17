"""config.settings.dev refuses to serve a deployed host.

The API once ran with DJANGO_SETTINGS_MODULE=config.settings.dev. Nothing failed:
Django answered every request with HTTP 400, DEBUG was on, and real MFA
enrollments were encrypted with the key published in this repository. Pointing
the settings module at dev is a deploy-time mistake, so it fails at import.
"""

import subprocess
import sys
from pathlib import Path

import pytest

API_ROOT = Path(__file__).resolve().parents[1]

# Any inherited value would decide the outcome instead of the test's own env.
_INHERITED = ("RENDER", "RENDER_EXTERNAL_HOSTNAME", "DJANGO_SETTINGS_MODULE")


def _import_dev_settings(**env: str) -> subprocess.CompletedProcess[str]:
    child_env = {
        "PATH": "/usr/bin:/bin",
        "PYTHONPATH": str(API_ROOT),
        "PYTHONDONTWRITEBYTECODE": "1",
    }
    child_env.update({k: v for k, v in env.items() if k not in _INHERITED})
    # Pass the markers explicitly so the parent's environment cannot leak in.
    for marker in ("RENDER", "RENDER_EXTERNAL_HOSTNAME"):
        if marker in env:
            child_env[marker] = env[marker]
    return subprocess.run(
        [sys.executable, "-c", "import config.settings.dev"],
        check=False,
        capture_output=True,
        text=True,
        env=child_env,
        cwd=API_ROOT,
    )


@pytest.mark.parametrize(
    "marker",
    [
        {"RENDER": "true"},
        {"RENDER_EXTERNAL_HOSTNAME": "accounts-concern.onrender.com"},
    ],
)
def test_dev_settings_refuse_to_load_on_render(marker):
    result = _import_dev_settings(**marker)
    assert result.returncode != 0
    assert "config.settings.prod" in result.stderr


def test_dev_settings_still_load_locally():
    result = _import_dev_settings()
    assert result.returncode == 0, result.stderr


def test_development_trusts_the_portal_origin_on_every_local_port():
    """The BFF forwards the browser Origin and Django's CSRF check compares it
    against CSRF_TRUSTED_ORIGINS. The Playwright server runs on 3100, so without
    that origin every write from the e2e run fails the check while the read-only
    pages still pass — a failure that looks like a broken feature, not config.
    """
    from config.settings import dev

    for origin in (
        "http://127.0.0.1:3000",
        "http://localhost:3000",
        "http://127.0.0.1:3100",
        "http://localhost:3100",
    ):
        assert origin in dev.CSRF_TRUSTED_ORIGINS, origin
