"""Django email backend that delivers through Resend's HTTP API.

Resend's API takes JSON at ``POST /emails`` and returns a message id. This
backend keeps Django's ``EmailMessage``/``EmailMultiAlternatives`` call sites
unchanged, so the rest of the codebase does not know which provider is in use.

No SDK is required: the standard library HTTP client is enough, and it keeps
the production dependency list unchanged.
"""

from __future__ import annotations

import base64
import json
import logging
from urllib import error, request

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.core.mail.backends.base import BaseEmailBackend

logger = logging.getLogger(__name__)


class EmailDeliveryError(RuntimeError):
    """Resend rejected a message or could not be reached."""


class ResendEmailBackend(BaseEmailBackend):
    def __init__(self, fail_silently: bool = False, **kwargs: object) -> None:
        super().__init__(fail_silently=fail_silently, **kwargs)
        self.api_key = (getattr(settings, "RESEND_API_KEY", "") or "").strip()
        self.base_url = (
            getattr(settings, "RESEND_BASE_URL", "") or "https://api.resend.com"
        ).rstrip("/")
        self.timeout = float(getattr(settings, "RESEND_TIMEOUT", 10) or 10)
        if not self.api_key:
            raise ImproperlyConfigured("Set RESEND_API_KEY to send email.")

    def send_messages(self, email_messages) -> int:
        if not email_messages:
            return 0
        sent = 0
        for message in email_messages:
            try:
                self._send(message)
                sent += 1
            except Exception:
                if not self.fail_silently:
                    raise
                logger.exception("Resend could not deliver an email")
        return sent

    def _send(self, message) -> None:
        payload = self._payload(message)
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        http_request = request.Request(
            f"{self.base_url}/emails",
            data=body,
            method="POST",
            headers={
                "Authorization": f"Bearer {self.api_key}",
                "Content-Type": "application/json",
                "Accept": "application/json",
                "User-Agent": "accounts-concern-api/1.0",
            },
        )
        try:
            with request.urlopen(http_request, timeout=self.timeout) as response:
                raw = response.read()
        except error.HTTPError as exc:
            raise EmailDeliveryError(
                f"Resend rejected the message with HTTP {exc.code}: {self._detail(exc)}"
            ) from exc
        except error.URLError as exc:
            raise EmailDeliveryError(f"Resend could not be reached: {exc.reason}") from exc
        except TimeoutError as exc:
            raise EmailDeliveryError("Resend did not respond before the timeout.") from exc

        try:
            message_id = json.loads(raw or b"{}").get("id")
        except (ValueError, AttributeError):
            message_id = None
        logger.debug("Resend accepted an email", extra={"resend_id": message_id})

    @staticmethod
    def _detail(exc: error.HTTPError) -> str:
        try:
            body = exc.read().decode("utf-8", "replace")
            parsed = json.loads(body)
            detail = parsed.get("message") or parsed.get("name") or body
        except (ValueError, AttributeError, OSError):
            detail = exc.reason or "no response body"
        return str(detail)[:300]

    def _payload(self, message) -> dict[str, object]:
        to = [address for address in (message.to or []) if address]
        cc = [address for address in (getattr(message, "cc", None) or []) if address]
        bcc = [address for address in (getattr(message, "bcc", None) or []) if address]
        if not (to or cc or bcc):
            raise EmailDeliveryError("The email has no recipients.")

        payload: dict[str, object] = {
            "from": message.from_email or settings.DEFAULT_FROM_EMAIL,
            "to": to or cc or bcc,
            "subject": message.subject,
            "text": message.body,
        }
        if to:
            if cc:
                payload["cc"] = cc
            if bcc:
                payload["bcc"] = bcc
        elif cc and bcc:
            payload["bcc"] = bcc

        reply_to = [address for address in (getattr(message, "reply_to", None) or []) if address]
        if reply_to:
            payload["reply_to"] = reply_to[0] if len(reply_to) == 1 else reply_to

        html = self._html(message)
        if html:
            payload["html"] = html

        attachments = self._attachments(message)
        if attachments:
            payload["attachments"] = attachments

        headers = getattr(message, "extra_headers", None)
        if headers:
            payload["headers"] = {str(key): str(value) for key, value in headers.items()}

        return payload

    @staticmethod
    def _html(message) -> str | None:
        for content, mimetype in getattr(message, "alternatives", None) or []:
            if mimetype == "text/html":
                return content if isinstance(content, str) else content.decode("utf-8")
        return None

    @staticmethod
    def _attachments(message) -> list[dict[str, str]]:
        encoded: list[dict[str, str]] = []
        for attachment in getattr(message, "attachments", None) or []:
            if len(attachment) == 3:
                filename, content, mimetype = attachment
            else:
                filename, content = attachment
                mimetype = None
            if isinstance(content, str):
                content = content.encode("utf-8")
            item = {
                "filename": str(filename),
                "content": base64.b64encode(content).decode("ascii"),
            }
            if mimetype:
                item["content_type"] = str(mimetype)
            encoded.append(item)
        return encoded
