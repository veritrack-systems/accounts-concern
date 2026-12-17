"""Create a working set of portal accounts for local testing.

Run it from the repository root:

    services/api/.venv/bin/python services/api/manage.py seed_demo_portal

It refuses to run unless DEBUG is True AND the database host is local, so the
fixed passwords below can never reach a deployed host. An explicit
SEED_ALLOW_NONLOCAL=1 override exists for a throwaway remote dev database. Re-running
it resets the passwords and keeps the data, so it is safe to use whenever a test
wipes the accounts.
"""

from __future__ import annotations

import os
from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection
from django.utils import timezone

from accounts.models import Role, User
from clients.models import (
    Client,
    ClientCompany,
    ClientMembership,
    ClientRequest,
    StaffAssignment,
)
from config.database import is_local_host
from documents.models import DocumentRequestItem
from messaging.models import Message, Thread
from tasks.models import Task

# One shared password keeps the local sign-in quick to type. It meets every
# validator (12 characters, not numeric, not common) and is dev-only by the
# settings check above.
PASSWORD = "portal-demo-2026"

# The same TOTP secret for every staff account, so one authenticator entry
# works for all of them. Dev-only, like the password.
TOTP_SECRET = "JBSWY3DPEHPK3PXP"

ACCOUNTS = [
    ("partner@example.com", "Ama Owusu", Role.PARTNER, True),
    ("manager@example.com", "Kwame Boateng", Role.MANAGER, True),
    ("staff@example.com", "Adjoa Mensah", Role.STAFF, True),
    ("client@example.com", "Kofi Asante", Role.CLIENT, False),
    ("client2@example.com", "Esi Nyarko", Role.CLIENT, False),
]


def _is_local_db(host: str) -> bool:
    """True when a database host (from Django's settings) is loopback/local."""
    cleaned = (host or "").strip().lower()
    # Unix socket paths (empty host or /var/run/...): always on this machine.
    if not cleaned or cleaned.startswith("/") or cleaned == ".":
        return True
    host = f"[{cleaned}]" if ":" in cleaned else cleaned
    return is_local_host(f"postgresql://{host}/db")


class Command(BaseCommand):
    help = "Create local-only portal accounts and sample data for testing the UI."

    def handle(self, *args, **options):
        if not settings.DEBUG:
            raise CommandError(
                "seed_demo_portal creates accounts with a known password. "
                "It only runs with DEBUG=True (config.settings.dev)."
            )
        db_host = connection.settings_dict.get("HOST", "")
        if not _is_local_db(db_host) and os.environ.get("SEED_ALLOW_NONLOCAL") != "1":
            raise CommandError(
                "seed_demo_portal creates accounts with a known password and the "
                f"database host {db_host!r} is not local. Point DATABASE_URL at "
                "the local Compose database, or set SEED_ALLOW_NONLOCAL=1 to "
                "override for a throwaway remote dev database."
            )

        people: dict[str, User] = {}
        for email, name, role, staff in ACCOUNTS:
            user, _ = User.objects.get_or_create(email=email, defaults={"name": name})
            user.name = name
            user.role = role
            user.is_staff = staff
            user.is_superuser = role == Role.PARTNER
            user.is_active = True
            user.set_password(PASSWORD)
            user.email_verified_at = timezone.now()
            user.failed_attempts = 0
            user.locked_until = None
            if staff:
                user.totp_secret = TOTP_SECRET
                user.totp_confirmed = True
                user.mfa_enabled = True
            user.save()
            people[email] = user

        partner = people["partner@example.com"]
        manager = people["manager@example.com"]
        staff = people["staff@example.com"]
        client = people["client@example.com"]
        client2 = people["client2@example.com"]

        alpha, _ = Client.objects.get_or_create(
            display_name="Kofi Mensah Trading",
            defaults={"type": Client.Type.COMPANY, "assigned_manager": manager},
        )
        alpha.assigned_manager = manager
        alpha.save(update_fields=["assigned_manager"])
        beta, _ = Client.objects.get_or_create(
            display_name="Accra Logistics Ltd", defaults={"type": Client.Type.COMPANY}
        )

        ClientCompany.objects.get_or_create(
            client=alpha,
            legal_name="Kofi Mensah Trading Enterprise",
            defaults={
                "reg_no": "CS123456789",
                "tin": "C0011223344",
                "vat_no": "VAT-998877",
                "year_end": "12-31",
                "industry": "Wholesale",
            },
        )
        ClientCompany.objects.get_or_create(
            client=beta,
            legal_name="Accra Logistics Ltd",
            defaults={"year_end": "06-30", "industry": "Freight"},
        )

        # Both client users see Alpha; only the first also reaches Beta, so the
        # difference between "my clients" and "everything" is visible.
        ClientMembership.objects.get_or_create(user=client, client=alpha)
        ClientMembership.objects.get_or_create(user=client2, client=alpha)
        ClientMembership.objects.get_or_create(user=client2, client=beta)
        StaffAssignment.objects.get_or_create(user=staff, client=alpha)

        today = timezone.localdate()
        request_row, _ = ClientRequest.objects.get_or_create(
            client=alpha,
            title="2025 year-end pack",
            defaults={
                "description": "Everything needed to close the year.",
                "due_date": today - timedelta(days=3),
                "created_by": partner,
            },
        )
        DocumentRequestItem.objects.get_or_create(
            request=request_row, label="Bank statements (January to December)"
        )
        DocumentRequestItem.objects.get_or_create(
            request=request_row, label="Fixed asset register"
        )
        ClientRequest.objects.get_or_create(
            client=alpha,
            title="VAT returns Q3",
            defaults={"due_date": today + timedelta(days=5), "created_by": partner},
        )

        thread, created = Thread.objects.get_or_create(
            client=alpha, subject="Question about your PAYE filing"
        )
        if created or not thread.messages.exists():
            thread.participants.add(client, staff, manager)
            Message.objects.create(
                thread=thread,
                sender=staff,
                body=(
                    "Hello Kofi, we noticed the PAYE return for October is missing. "
                    "Could you send the payroll summary?"
                ),
            )
            Message.objects.create(
                thread=thread,
                sender=client,
                body="Thanks — I will send it over this afternoon.",
            )
            Message.objects.create(
                thread=thread,
                sender=staff,
                body="Perfect, thank you. No rush.",
            )

        thread2, created2 = Thread.objects.get_or_create(
            client=alpha, subject="Year-end planning"
        )
        if created2 or not thread2.messages.exists():
            thread2.participants.add(client, manager)
            Message.objects.create(
                thread=thread2,
                sender=manager,
                body="Shall we book a planning call for next week?",
            )

        Task.objects.get_or_create(
            client=alpha,
            title="Chase missing payroll summary",
            defaults={
                "status": Task.Status.TODO,
                "priority": Task.Priority.HIGH,
                "assignee": staff,
                "client_visible": True,
                "created_by": partner,
                "due": today + timedelta(days=2),
            },
        )
        Task.objects.get_or_create(
            client=alpha,
            title="Review draft accounts",
            defaults={
                "status": Task.Status.IN_PROGRESS,
                "priority": Task.Priority.NORMAL,
                "assignee": manager,
                "client_visible": False,
                "created_by": partner,
            },
        )

        self.stdout.write(self.style.SUCCESS("Demo portal data ready.\n"))
        self.stdout.write(f"  Password for every account: {PASSWORD}")
        self.stdout.write(f"  TOTP secret for staff:      {TOTP_SECRET}")
        self.stdout.write("")
        self.stdout.write("  partner@example.com   Partner — everything, audit log, Django admin")
        self.stdout.write("  manager@example.com   Manager  — assigned clients, team & access")
        self.stdout.write("  staff@example.com     Staff    — Alpha only")
        self.stdout.write("  client@example.com    Client   — Alpha only, no second factor")
        self.stdout.write("  client2@example.com   Client   — Alpha and Beta")
        self.stdout.write("")
        self.stdout.write("  Sign in at http://127.0.0.1:3000/portal/login")
        self.stdout.write("  Django admin at http://127.0.0.1:8000/manage-internal/ (partner only)")
