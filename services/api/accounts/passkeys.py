"""WebAuthn (passkey) ceremonies, wrapping py_webauthn.

The RP id and allowed origins come from settings so the same code works on
localhost (``localhost``) and in production (``acconcern.com``). Chrome, Safari
and Edge all speak the same discoverable-credential flow used here.
"""

from __future__ import annotations

import json
from typing import Any

from django.conf import settings
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from .models import Passkey, User


class PasskeyError(Exception):
    pass


def _rp_id() -> str:
    return settings.WEBAUTHN_RP_ID


def _origins() -> list[str]:
    return list(settings.WEBAUTHN_ORIGINS)


def registration_options(user: User) -> tuple[str, str]:
    """Return (options_json, challenge_b64) for navigator.credentials.create()."""
    existing = [
        PublicKeyCredentialDescriptor(id=text_to_bytes(passkey.credential_id))
        for passkey in user.passkeys.all()
    ]
    options = generate_registration_options(
        rp_id=_rp_id(),
        rp_name=settings.WEBAUTHN_RP_NAME,
        user_id=user.pk.bytes,
        user_name=user.email,
        user_display_name=user.name or user.email,
        exclude_credentials=existing,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
        timeout=60_000,
    )
    return options_to_json(options), bytes_to_base64url(options.challenge)


def verification_from_registration(credential: dict[str, Any], expected_challenge: str):
    try:
        return verify_registration_response(
            credential=credential,
            expected_challenge=base64url_to_bytes(expected_challenge),
            expected_rp_id=_rp_id(),
            expected_origin=_origins(),
            # A passkey is a possession factor; requiring user verification
            # (PIN or biometric) stops a borrowed unlocked device from signing
            # in, and matches the "required" option the browser was sent.
            require_user_verification=True,
        )
    except Exception as error:  # py_webauthn raises several exception types
        raise PasskeyError("The passkey could not be verified.") from error


def authentication_options(user: User | None) -> tuple[str, str]:
    """Return (options_json, challenge_b64). Passing a user lists their keys."""
    allow = []
    if user is not None:
        allow = [
            PublicKeyCredentialDescriptor(id=text_to_bytes(passkey.credential_id))
            for passkey in user.passkeys.all()
        ]
    options = generate_authentication_options(
        rp_id=_rp_id(),
        allow_credentials=allow,
        user_verification=UserVerificationRequirement.REQUIRED,
        timeout=60_000,
    )
    return options_to_json(options), bytes_to_base64url(options.challenge)


def verify_authentication(
    *, credential: dict[str, Any], expected_challenge: str, passkey: Passkey
):
    try:
        return verify_authentication_response(
            credential=credential,
            expected_challenge=base64url_to_bytes(expected_challenge),
            expected_rp_id=_rp_id(),
            expected_origin=_origins(),
            credential_public_key=bytes(passkey.public_key),
            credential_current_sign_count=passkey.sign_count,
            require_user_verification=True,
        )
    except Exception as error:  # several py_webauthn exception types
        raise PasskeyError("The passkey could not be verified.") from error


def text_to_bytes(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    import base64

    return base64.urlsafe_b64decode(value + padding)


def options_as_dict(raw: str) -> dict:
    return json.loads(raw)


def _canonical_credential_id(raw_id: str) -> str:
    """Normalise the browser's credential id (base64url) for a DB lookup."""
    raw = (raw_id or "").replace("+", "-").replace("/", "_").rstrip("=")
    # Our stored form is identical: base64url without padding.
    return raw
