import logging
from datetime import datetime
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core.mail import EmailMessage
from django.utils.html import strip_tags

from contact.firm import consultation_recipients, enquiry_recipients
from contact.models import Enquiry

logger = logging.getLogger(__name__)


def accra_today():
    return datetime.now(ZoneInfo("Africa/Accra")).date()


def store_and_notify(*, kind: str, cleaned: dict, ip_hash: str) -> Enquiry:
    enquiry = Enquiry.objects.create(
        kind=kind,
        name=cleaned["name"],
        email=cleaned["email"],
        phone=cleaned.get("phone", ""),
        message=strip_tags(cleaned.get("message") or cleaned.get("notes") or ""),
        preferred_date=cleaned.get("preferredDate"),
        mode=cleaned.get("mode", ""),
        topic=cleaned.get("topic", ""),
        ip_hash=ip_hash,
    )
    if kind == Enquiry.Kind.BOOKING:
        subject = "Consultation request"
        detail = "\n".join(
            [
                f"Date: {enquiry.preferred_date}",
                f"Mode: {enquiry.mode}",
                f"Topic: {enquiry.topic}",
                "",
                enquiry.message,
            ]
        )
    else:
        subject = "Website contact enquiry"
        detail = enquiry.message
    body = "\n".join(
        [
            f"Name: {enquiry.name}",
            f"Email: {enquiry.email}",
            f"Phone: {enquiry.phone or '-'}",
            "",
            detail,
        ]
    )
    message = EmailMessage(
        subject=subject,
        body=body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=(
            consultation_recipients()
            if kind == Enquiry.Kind.BOOKING
            else enquiry_recipients()
        ),
        reply_to=[enquiry.email],
    )
    try:
        message.send(fail_silently=False)
    except Exception:
        logger.exception("Enquiry stored but notification email failed")
        raise
    return enquiry
