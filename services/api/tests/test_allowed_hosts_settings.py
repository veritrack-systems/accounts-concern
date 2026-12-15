"""ALLOWED_HOSTS includes the hostname Render injects for the service.

A typo in ALLOWED_HOSTS is well-formed, so validation cannot catch it, and the
service then answers every request with HTTP 400 while the deploy reports
success. Reading RENDER_EXTERNAL_HOSTNAME removes that failure mode.
"""

from config.settings.base import _allowed_hosts


def test_adds_the_render_hostname_when_the_configured_value_is_wrong():
    hosts = _allowed_hosts(
        {
            "ALLOWED_HOSTS": "accounts-concern-api.onrender.com",
            "RENDER_EXTERNAL_HOSTNAME": "accounts-concern.onrender.com",
        }
    )
    assert "accounts-concern.onrender.com" in hosts
    assert "accounts-concern-api.onrender.com" in hosts


def test_keeps_the_configured_hosts_without_render():
    assert _allowed_hosts({"ALLOWED_HOSTS": "www.acconcern.com,api.acconcern.com"}) == [
        "www.acconcern.com",
        "api.acconcern.com",
    ]


def test_does_not_duplicate_the_render_hostname():
    hosts = _allowed_hosts(
        {
            "ALLOWED_HOSTS": "accounts-concern.onrender.com",
            "RENDER_EXTERNAL_HOSTNAME": "accounts-concern.onrender.com",
        }
    )
    assert hosts == ["accounts-concern.onrender.com"]


def test_falls_back_to_localhost_when_unset():
    assert _allowed_hosts({}) == ["localhost", "127.0.0.1"]


def test_the_render_hostname_alone_is_enough():
    hosts = _allowed_hosts({"RENDER_EXTERNAL_HOSTNAME": "accounts-concern.onrender.com"})
    assert "accounts-concern.onrender.com" in hosts
