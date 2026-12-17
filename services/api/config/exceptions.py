import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def api_exception_handler(exc, context):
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
