import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def api_exception_handler(exc, context):
    """Give every error the shape the portal client expects.

    DRF's own ValidationError renders as a bare ``{"field": ["message"]}``.
    Both BFF clients (``apps/web/lib/api.ts`` and ``portal-api.ts``) read
    ``errors`` to attach a message to the right field, so an unwrapped error
    silently degraded to "Something went wrong" on every form. Wrap it, and
    keep ``detail`` for an alert that sits above the form.

    Django's core ValidationError is not one DRF handles. Query filters such
    as ``?client=<not-a-uuid>`` raise it from the ORM and used to surface as an
    unhandled 500; treat it as a malformed request instead.
    """
    if isinstance(exc, DjangoValidationError):
        return Response({"status": "error", "detail": "Invalid request."}, status=400)

    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API error")
        return Response({"status": "error", "detail": "The enquiry service failed."}, status=500)

    if isinstance(exc, ValidationError):
        errors = response.data
        if isinstance(errors, dict) and not {"status", "errors", "detail"} & set(errors):
            response.data = {
                "status": "error",
                "detail": "Please correct the highlighted fields.",
                "errors": errors,
            }
    return response
