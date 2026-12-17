import logging
from datetime import datetime
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core.mail import EmailMessage

from contact.firm import consultation_recipients, enquiry_recipients
from contact.models import Enquiry

logger = logging.getLogger(__name__)


def accra_today():
    return datetime.now(ZoneInfo("Africa/Accra")).date()


def _booking_labels(enquiry: Enquiry) -> tuple[str, str]:
    """Human labels for the stored codes, so the acknowledgement reads plainly."""
    from contact.serializers import MODES, TOPICS

    return (
        dict(MODES).get(enquiry.mode, enquiry.mode),
        dict(TOPICS).get(enquiry.topic, enquiry.topic),
    )


def _send_booking_acknowledgement(enquiry: Enquiry) -> None:
    """Tell the visitor their consultation request arrived.

    The visitor is not a portal user, so email is the only proof the request
    was received. The message repeats only what they submitted (date, mode,
    topic) and replies go to the consultations inbox. It carries no portal
    link, no internal notes and no figures.
    """
    mode, topic = _booking_labels(enquiry)
    preferred = (
        enquiry.preferred_date.strftime("%d %B %Y")
        if enquiry.preferred_date
        else "the date you chose"
    )
    body = "\n".join(
        [
            f"Hello {enquiry.name},",
            "",
            "Your consultation request has been received. We will be in touch "
            "shortly to agree a time.",
            "",
            f"Preferred date: {preferred}",
            f"Mode: {mode}",
            f"Topic: {topic}",
            "",
            "If any of this is wrong, or you need to change it, reply to this email.",
            "",
            "This is a request, not a confirmed appointment.",
        ]
    )
    EmailMessage(
        subject="We received your consultation request",
        body=body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[enquiry.email],
        reply_to=consultation_recipients(),
    ).send(fail_silently=False)


def store_and_notify(*, kind: str, cleaned: dict, ip_hash: str) -> Enquiry:
    enquiry = Enquiry.objects.create(
        kind=kind,
        name=cleaned["name"],
        email=cleaned["email"],
        phone=cleaned.get("phone", ""),
        message=(cleaned.get("message") or cleaned.get("notes") or ""),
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
        # The enquiry is already stored. A notification failure is logged but
        # not raised: returning an error invites the visitor to submit again,
        # which creates a duplicate row and duplicate email later.
        logger.exception("Enquiry stored but notification email failed")
        notified = False
    else:
        notified = True

    # Only acknowledge after the firm was actually notified. If the practice
    # never received the request, telling the visitor "we will be in touch"
    # would be a promise nobody can keep.
    if kind == Enquiry.Kind.BOOKING and notified:
        try:
            _send_booking_acknowledgement(enquiry)
        except Exception:
            # The request is stored and the firm has it; a failed acknowledgement
            # must not turn a successful submission into an error the visitor
            # retries (which would duplicate the enquiry).
            logger.exception("Consultation stored but visitor acknowledgement failed")
    return enquiry
