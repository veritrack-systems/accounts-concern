"""Partner-only audit viewer with filters and CSV export."""

from __future__ import annotations

import csv
from datetime import datetime, time

from django.http import HttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role
from audit.models import AuditAction, AuditLog
from audit.services import record
from clients.models import Client
from clients.tenancy import PartnerPermission, PortalPermission, StaffPermission

EXPORT_LIMIT = 50_000


def _filtered(request):
    queryset = AuditLog.objects.select_related("actor", "client")
    params = request.query_params

    action = params.get("action")
    if action:
        queryset = queryset.filter(action=action)
    actor_id = params.get("actor")
    if actor_id:
        queryset = queryset.filter(actor_id=actor_id)
    client_id = params.get("client")
    if client_id:
        queryset = queryset.filter(client_id=client_id)
    date_from = parse_date(params.get("from", "") or "")
    if date_from:
        queryset = queryset.filter(created_at__date__gte=date_from)
    date_to = parse_date(params.get("to", "") or "")
    if date_to:
        queryset = queryset.filter(created_at__date__lte=date_to)
    search = params.get("q", "").strip()
    if search:
        queryset = queryset.filter(object_type__icontains=search) | queryset.filter(
            actor_email__icontains=search
        )
    return queryset.order_by("-created_at")


class AuditListView(APIView):
    permission_classes = [PartnerPermission]

    def get(self, request):
        try:
            requested_limit = int(request.query_params.get("limit", 500))
            offset = max(int(request.query_params.get("offset", 0)), 0)
        except ValueError:
            return Response(
                {"status": "error", "detail": "Limit and offset must be integers."},
                status=400,
            )
        limit = min(max(requested_limit, 1), 500)
        queryset = _filtered(request)
        total = queryset.count()
        rows = queryset[offset : offset + limit]
        return Response(
            {
                "actions": AuditAction.choices,
                "total": total,
                "limit": limit,
                "offset": offset,
                "events": [
                    {
                        "id": str(entry.pk),
                        "created_at": entry.created_at,
                        "actor": entry.actor_email or None,
                        "actor_role": entry.actor_role,
                        "action": entry.action,
                        "object_type": entry.object_type,
                        "object_id": entry.object_id,
                        "client": str(entry.client_id) if entry.client_id else None,
                        "metadata": entry.metadata,
                    }
                    for entry in rows
                ],
            }
        )


class AuditExportView(APIView):
    permission_classes = [PartnerPermission]

    def get(self, request):
        queryset = _filtered(request)[:EXPORT_LIMIT]
        stamp = timezone.now().strftime("%Y%m%dT%H%M%SZ")
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="audit-{stamp}.csv"'
        writer = csv.writer(response)
        writer.writerow(
            [
                "timestamp",
                "actor",
                "actor_role",
                "action",
                "object_type",
                "object_id",
                "client",
                "ip_hash",
                "metadata",
            ]
        )
        for entry in queryset.iterator():
            writer.writerow(
                [
                    entry.created_at.isoformat(),
                    entry.actor_email,
                    entry.actor_role,
                    entry.action,
                    entry.object_type,
                    entry.object_id,
                    str(entry.client_id) if entry.client_id else "",
                    entry.ip_hash,
                    entry.metadata,
                ]
            )
        record(
            action=AuditAction.AUDIT_EXPORTED,
            request=request,
            actor=request.user,
            object_type="audit_log",
            metadata={"rows": queryset.count()},
        )
        return response


class StaffDashboardView(APIView):
    """Counts and short lists for the staff home. Scoped to the caller's clients."""

    permission_classes = [StaffPermission]

    def get(self, request):
        from clients.models import ClientRequest
        from clients.tenancy import clients_for_user
        from documents.models import Document
        from messaging.models import Thread
        from tasks.models import Appointment, Task

        clients = clients_for_user(request.user)
        today = timezone.localdate()
        upcoming = Appointment.objects.filter(
            client__in=clients,
            start__gte=timezone.now(),
            status__in=[Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED],
        ).order_by("start")[:5]
        return Response(
            {
                "clients": clients.count(),
                "open_requests": ClientRequest.objects.filter(
                    client__in=clients, status=ClientRequest.Status.OPEN
                ).count(),
                "open_tasks": Task.objects.filter(
                    client__in=clients, status__in=[Task.Status.TODO, Task.Status.IN_PROGRESS]
                ).count(),
                "documents": Document.objects.filter(client__in=clients).count(),
                "threads": Thread.objects.filter(client__in=clients).count(),
                "upcoming_appointments": [
                    {
                        "id": str(item.pk),
                        "client": str(item.client_id),
                        "start_utc": item.start.isoformat(),
                        "status": item.status,
                    }
                    for item in upcoming
                ],
                "role": request.user.role,
                "today": today,
            }
        )


class ClientDashboardView(APIView):
    """The client home: what needs attention, in one response.

    Everything is scoped to the caller's memberships. Figures are counts and
    due dates only; no document contents, TINs or financial values are returned.
    """

    permission_classes = [PortalPermission]

    def get(self, request):
        from clients.models import ClientRequest
        from clients.tenancy import clients_for_user
        from documents.models import Document
        from messaging.models import Message, Thread
        from tasks.models import Appointment, Task

        clients = clients_for_user(request.user)
        now = timezone.now()
        today = timezone.localdate()

        open_requests = ClientRequest.objects.filter(
            client__in=clients, status=ClientRequest.Status.OPEN
        ).select_related("client")
        upcoming = (
            Appointment.objects.filter(
                client__in=clients,
                start__gte=now,
                status__in=[Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED],
            )
            .select_related("client")
            .order_by("start")[:5]
        )
        recent_documents = Document.objects.filter(
            client__in=clients, visibility=Document.Visibility.CLIENT
        ).select_related("client").order_by("-created_at")[:5]
        open_tasks = Task.objects.filter(
            client__in=clients,
            client_visible=True,
            status__in=[Task.Status.TODO, Task.Status.IN_PROGRESS],
        ).select_related("client").order_by("due", "-created_at")[:5]
        threads = Thread.objects.filter(client__in=clients)
        if request.user.role == Role.CLIENT:
            threads = threads.filter(participants=request.user)
        threads = threads.order_by("-updated_at")
        # Unread means: a message not sent by this user, with no receipt from
        # them. The previous query selected messages that *have* a receipt from
        # the caller, so it counted what they had already read and reported zero
        # for a full inbox.
        unread = (
            Message.objects.filter(thread__in=threads)
            .exclude(sender=request.user)
            .exclude(receipts__user=request.user)
            .count()
        )

        if request.user.role == Role.CLIENT:
            document_counts = Document.objects.filter(
                client__in=clients, visibility=Document.Visibility.CLIENT
            )
        else:
            document_counts = Document.objects.filter(client__in=clients)

        return Response(
            {
                "today": today,
                "counts": {
                    "open_requests": open_requests.count(),
                    "open_tasks": open_tasks.count(),
                    "documents": document_counts.count(),
                    "threads": threads.count(),
                    "upcoming_appointments": Appointment.objects.filter(
                        client__in=clients,
                        start__gte=now,
                        status__in=[Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED],
                    ).count(),
                },
                "requests": [
                    {
                        "id": str(item.pk),
                        "client": item.client.display_name,
                        "title": item.title,
                        "due_date": item.due_date,
                        "status": item.status,
                    }
                    for item in open_requests[:5]
                ],
                "tasks": [
                    {
                        "id": str(item.pk),
                        "client": item.client.display_name if item.client else "",
                        "title": item.title,
                        "due": item.due,
                        "status": item.status,
                        "priority": item.priority,
                    }
                    for item in open_tasks
                ],
                "documents": [
                    {
                        "id": str(item.pk),
                        "client": item.client.display_name,
                        "filename": item.filename,
                        "category": item.category,
                        "created_at": item.created_at,
                    }
                    for item in recent_documents
                ],
                "threads": [
                    {
                        "id": str(item.pk),
                        "client": item.client.display_name,
                        "subject": item.subject,
                        "updated_at": item.updated_at,
                    }
                    for item in threads[:5]
                ],
                "appointments": [
                    {
                        "id": str(item.pk),
                        "client": item.client.display_name,
                        "start_accra": item.start.astimezone(
                            __import__("zoneinfo").ZoneInfo("Africa/Accra")
                        ).isoformat(),
                        "mode": item.mode,
                        "status": item.status,
                    }
                    for item in upcoming
                ],
                "unread_messages": unread,
            }
        )


__all__ = ["Role", "Client", "datetime", "time"]
