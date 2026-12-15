"""Minimal, correct iCalendar (RFC 5545) writer for an appointment.

Times are emitted in UTC with a trailing ``Z``. A calendar client converts to
the viewer's zone; the meeting was chosen in Africa/Accra and is the same
instant. Lines are folded at 75 octets and text is escaped per the RFC.
"""

from __future__ import annotations

import uuid
from datetime import UTC

from django.conf import settings

from config.firm import firm_name


def _escape_text(value: str) -> str:
    return (
        (value or "")
        .replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\r\n", "\\n")
        .replace("\n", "\\n")
    )


def _fold(line: str) -> str:
    """Fold a content line to 75 octets without splitting a UTF-8 character."""
    encoded = line.encode("utf-8")
    if len(encoded) <= 75:
        return line
    out: list[str] = []
    current = b""
    limit = 75
    for char in line:
        chunk = char.encode("utf-8")
        if len(current) + len(chunk) > limit:
            out.append(current.decode("utf-8"))
            current = b""
            limit = 74  # continuation lines start with a space
        current += chunk
    if current:
        out.append(current.decode("utf-8"))
    return "\r\n ".join(out)


def _utc(value) -> str:
    return value.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")


def build_ics(appointment) -> str:
    uid = f"{appointment.pk}@accounts-concern"
    stamp = _utc(appointment.created_at)
    description = appointment.notes or ""
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        f"PRODID:-//{firm_name()}//Client Portal//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        f"UID:{uid}",
        f"DTSTAMP:{stamp}",
        f"DTSTART:{_utc(appointment.start)}",
        f"DTEND:{_utc(appointment.end)}",
        f"SUMMARY:{_escape_text('Appointment')}",
        f"DESCRIPTION:{_escape_text(description)}",
        f"LOCATION:{_escape_text(appointment.mode)}",
        (
            "STATUS:"
            + (
                "CANCELLED"
                if appointment.status == appointment.Status.CANCELLED
                else "CONFIRMED"
            )
        ),
        f"SEQUENCE:{int(appointment.updated_at.timestamp())}",
        f"ORGANIZER;CN={_escape_text(settings.WEBAUTHN_RP_NAME)}:mailto:{settings.DEFAULT_FROM_EMAIL}",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "\r\n".join(_fold(line) for line in lines) + "\r\n"


__all__ = ["build_ics", "uuid"]
