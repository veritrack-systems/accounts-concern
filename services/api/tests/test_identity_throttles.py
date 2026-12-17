"""Auth throttles answer 429 once the per-hour budget is spent.

The conftest autouse fixture clears LocMemCache around every test, so the
counters here are deterministic.
"""

import pytest


@pytest.mark.django_db
def test_login_throttle_returns_429_after_ten_attempts(api_client, client_user):
    statuses = []
    for _ in range(11):
        response = api_client.post(
            "/api/auth/login/",
            {"email": client_user.email, "password": "wrong-password"},
            content_type="application/json",
        )
        statuses.append(response.status_code)
    assert statuses[:10] == [400] * 5 + [423] * 5
    assert statuses[10] == 429


@pytest.mark.django_db
def test_mfa_throttle_returns_429_after_ten_attempts(api_client):
    statuses = []
    for _ in range(11):
        response = api_client.post(
            "/api/auth/mfa/totp/verify/", {"code": "000000"}, content_type="application/json"
        )
        statuses.append(response.status_code)
    assert statuses[:10] == [400] * 10
    assert statuses[10] == 429


@pytest.mark.django_db
def test_password_reset_throttle_returns_429_after_five_attempts(api_client):
    statuses = []
    for _ in range(6):
        response = api_client.post(
            "/api/auth/password/reset/",
            {"email": "someone@example.com"},
            content_type="application/json",
        )
        statuses.append(response.status_code)
    assert statuses[:5] == [200] * 5
    assert statuses[5] == 429
