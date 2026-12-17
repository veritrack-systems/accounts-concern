import logging

from django.db import DatabaseError, connection
from django.http import JsonResponse
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from contact.models import Enquiry
from contact.security import client_ip, hash_ip, rate_limited, verify_turnstile
from contact.serializers import BookingSerializer, ContactSerializer
from contact.services import store_and_notify

logger = logging.getLogger(__name__)


def health(_request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        database = "ok"
        status_code = 200
    except DatabaseError:
        logger.warning("Database health check failed")
        database = "error"
        status_code = 503
    payload = {"status": "ok" if status_code == 200 else "degraded", "database": database}
    return JsonResponse(payload, status=status_code)


class EnquiryView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]
    serializer_class = ContactSerializer
    kind = Enquiry.Kind.CONTACT

    def post(self, request):
        ip = client_ip(request)
        if rate_limited(self.kind, ip):
            response = Response(
                {
                    "status": "error",
                    "detail": "Too many requests from this network. Please try again in an hour.",
                },
                status=429,
            )
            response["Retry-After"] = "3600"
            return response

        serializer = self.serializer_class(data=request.data)
        if not serializer.is_valid():
            return Response({"status": "error", "errors": serializer.errors}, status=400)

        cleaned = serializer.validated_data
        if cleaned.get("companyWebsite"):
            return Response({"status": "accepted"}, status=200)

        if not verify_turnstile(cleaned["turnstileToken"], ip):
            return Response(
                {
                    "status": "error",
                    "errors": {"turnstileToken": ["The security check failed. Please try again."]},
                },
                status=400,
            )

        try:
            store_and_notify(kind=self.kind, cleaned=cleaned, ip_hash=hash_ip(ip))
        except Exception:
            logger.exception("Enquiry could not be stored")
            return Response(
                {
                    "status": "error",
                    "detail": (
                        "We could not send your message. Please use the email address on this page."
                    ),
                },
                status=502,
            )
        return Response({"status": "accepted"}, status=201)


class ContactView(EnquiryView):
    serializer_class = ContactSerializer
    kind = Enquiry.Kind.CONTACT


class BookingView(EnquiryView):
    serializer_class = BookingSerializer
    kind = Enquiry.Kind.BOOKING
