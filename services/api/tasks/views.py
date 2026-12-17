"""Staff tasks, client-visible requests, and appointments in Africa/Accra.

The ICS writer produces a standards-compliant VEVENT. Times are stored in UTC
and rendered as UTC (``Z``) in the invitation, which is what calendar clients
expect; the human-facing strings use Africa/Accra. That keeps a 14:00 Accra
meeting correct across DST zones even though Accra itself does not observe DST.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from django.db import transaction
from django.http import Http404, HttpResponse
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import STAFF_ROLES, User
from audit.models import AuditAction
from audit.services import record
from clients.models import Client
from clients.tenancy import (
    PortalPermission,
    StaffPermission,
    can_access_client,
    clients_for_user,
    scope_to_user,
)

from .ics import build_ics
from .models import Appointment, Task

ACCRA = ZoneInfo("Africa/Accra")

_STAFF_ROLE_CHOICES = [role.value for role in STAFF_ROLES]


class TaskSerializer(serializers.ModelSerializer):
    assignee = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True, role__in=_STAFF_ROLE_CHOICES),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Task
        fields = (
            "id",
            "client",
            "title",
            "description",
            "assignee",
            "due",
            "status",
            "priority",
            "type",
            "client_visible",
        )
        read_only_fields = ("id",)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # A client may only tick a visible request done. Every other field,
        # including tenancy FKs, is read-only for them even if a view forgets
        # to strip it.
        user = self.context.get("user")
        if user is not None and not getattr(user, "is_staff_role", False):
            for name in self.fields:
                if name not in {"id", "status"}:
                    self.fields[name].read_only = True

    def validate_assignee(self, assignee):
        if assignee is None:
            return assignee
        if not assignee.is_active or not assignee.is_staff_role:
            raise serializers.ValidationError("Assignee must be active staff.")

        client = self.instance.client if self.instance else None
        client_id = self.initial_data.get("client")
        if client_id:
            client = Client.objects.filter(pk=client_id).first()
        if client is not None:
            from clients.models import StaffAssignment

            if not StaffAssignment.objects.filter(user=assignee, client=client).exists():
                raise serializers.ValidationError("Assignee must be assigned to this client.")
        return assignee


class AppointmentSerializer(serializers.ModelSerializer):
    staff = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True, role__in=_STAFF_ROLE_CHOICES),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Appointment
        fields = (
            "id",
            "client",
            "staff",
            "start",
            "end",
            "mode",
            "status",
            "notes",
        )
        read_only_fields = ("id",)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        user = self.context.get("user")
        if user is not None and not getattr(user, "is_staff_role", False):
            for name in self.fields:
                if name not in {"id", "status"}:
                    self.fields[name].read_only = True

    def validate(self, attrs):
        client = attrs.get("client", self.instance.client if self.instance else None)
        staff = attrs.get("staff", self.instance.staff if self.instance else None)
        staff_was_changed = "staff" in attrs or self.instance is None or "client" in attrs
        if staff is not None and staff_was_changed:
            if not staff.is_active or not staff.is_staff_role:
                raise serializers.ValidationError(
                    {"staff": "Choose an active staff member."}
                )
            if client is not None:
                from clients.models import StaffAssignment

                if not StaffAssignment.objects.filter(user=staff, client=client).exists():
                    raise serializers.ValidationError(
                        {"staff": "That staff member is not assigned to this client."}
                    )
        return attrs


class TaskListView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = TaskSerializer

    def get(self, request):
        if request.user.is_staff_role:
            queryset = Task.objects.filter(
                client__in=clients_for_user(request.user)
            ) | Task.objects.filter(
                client__isnull=True, assignee=request.user
            )
        else:
            queryset = scope_to_user(Task.objects.all(), request.user).filter(client_visible=True)
        status_filter = request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return Response({"tasks": TaskSerializer(queryset.distinct()[:300], many=True).data})

    def post(self, request):
        if not request.user.is_staff_role:
            raise Http404()
        client = None
        if request.data.get("client"):
            client = clients_for_user(request.user).filter(pk=request.data["client"]).first()
            if client is None:
                raise Http404()
        serializer = TaskSerializer(data=request.data, context={"user": request.user})
        serializer.is_valid(raise_exception=True)
        task = serializer.save(created_by=request.user, client=client)
        record(
            action=AuditAction.TASK_CREATED,
            request=request,
            actor=request.user,
            client=task.client,
            object_type="task",
            object_id=task.pk,
        )
        return Response({"task": TaskSerializer(task).data}, status=201)


class TaskDetailView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = TaskSerializer

    def patch(self, request, pk):
        if request.user.is_staff_role:
            task = Task.objects.filter(
                pk=pk, client__in=clients_for_user(request.user)
            ).first() or Task.objects.filter(pk=pk, client__isnull=True).first()
            if task is None:
                raise Http404()
            if "client" in request.data:
                # A task can only be attached to a client the caller can reach;
                # otherwise PATCH would be a tenancy bypass.
                if request.data["client"]:
                    client = clients_for_user(request.user).filter(
                        pk=request.data["client"]
                    ).first()
                    if client is None:
                        raise Http404()
                else:
                    client = None
                serializer = TaskSerializer(
                    task, data=request.data, partial=True, context={"user": request.user}
                )
                serializer.is_valid(raise_exception=True)
                serializer.save(client=client)
            else:
                serializer = TaskSerializer(
                    task, data=request.data, partial=True, context={"user": request.user}
                )
                serializer.is_valid(raise_exception=True)
                serializer.save()
        else:
            task = scope_to_user(Task.objects.all(), request.user).filter(
                pk=pk, client_visible=True
            ).first()
            if task is None:
                raise Http404()
            # A client may only mark a visible request done; any other field or
            # value in the body is refused outright rather than ignored.
            if set(request.data) - {"status"}:
                return Response({"status": "error", "detail": "Not allowed."}, status=403)
            status = request.data.get("status")
            if status not in {Task.Status.DONE, None}:
                return Response({"status": "error", "detail": "Not allowed."}, status=403)
            payload = {"status": status} if status is not None else {}
            serializer = TaskSerializer(
                task, data=payload, partial=True, context={"user": request.user}
            )
            serializer.is_valid(raise_exception=True)
            serializer.save()
        record(
            action=AuditAction.TASK_UPDATED,
            request=request,
            actor=request.user,
            client=task.client,
            object_type="task",
            object_id=task.pk,
            metadata={"status": task.status},
        )
        return Response({"task": TaskSerializer(task).data})


def _parse(value: str) -> datetime:
    from django.utils.dateparse import parse_datetime

    parsed = parse_datetime(value) if value else None
    if parsed is None:
        raise ValueError("invalid datetime")
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=ACCRA)
    return parsed


class AppointmentListView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = AppointmentSerializer

    def get(self, request):
        queryset = scope_to_user(Appointment.objects.all(), request.user).order_by("start")
        client_id = request.query_params.get("client")
        if client_id:
            queryset = queryset.filter(client_id=client_id)
        return Response(
            {
                "appointments": [
                    _appointment_payload(item) for item in queryset[:200]
                ]
            }
        )

    def post(self, request):
        client = Client.objects.filter(pk=request.data.get("client")).first()
        if client is None or not can_access_client(request.user, client):
            raise Http404()
        try:
            start = _parse(request.data.get("start", ""))
            end = _parse(request.data.get("end", ""))
        except ValueError:
            return Response(
                {"status": "error", "detail": "Choose a start and end time."}, status=400
            )
        if end <= start:
            return Response({"status": "error", "detail": "End must be after start."}, status=400)

        staff = None
        if request.user.is_staff_role:
            staff = request.user
        elif request.data.get("staff"):
            staff = User.objects.filter(
                pk=request.data["staff"],
                is_active=True,
                role__in=_STAFF_ROLE_CHOICES,
            ).first()
            if staff is None:
                return Response(
                    {"status": "error", "detail": "Choose a practice staff member."},
                    status=400,
                )

        if staff is not None:
            if not staff.is_active or not staff.is_staff_role:
                return Response(
                    {"status": "error", "detail": "Choose an active staff member."},
                    status=400,
                )
            from clients.models import StaffAssignment

            if not StaffAssignment.objects.filter(user=staff, client=client).exists():
                return Response(
                    {
                        "status": "error",
                        "detail": "That staff member is not assigned to this client.",
                    },
                    status=400,
                )

        # Serialise bookings per client so two concurrent requests cannot both
        # pass the overlap check and land on the same slot.
        with transaction.atomic():
            Client.objects.select_for_update().filter(pk=client.pk).first()
            if staff is not None and Appointment.objects.filter(
                staff=staff,
                status__in=[Appointment.Status.REQUESTED, Appointment.Status.CONFIRMED],
                start__lt=end,
                end__gt=start,
            ).exists():
                return Response(
                    {"status": "error", "detail": "That time is already booked."}, status=409
                )

            appointment = Appointment.objects.create(
                client=client,
                staff=staff,
                start=start,
                end=end,
                mode=request.data.get("mode", Appointment.Mode.VIDEO),
                status=(
                    Appointment.Status.CONFIRMED
                    if request.user.is_staff_role
                    else Appointment.Status.REQUESTED
                ),
                notes=str(request.data.get("notes", ""))[:2000],
                created_by=request.user,
            )
        record(
            action=AuditAction.APPOINTMENT_CREATED,
            request=request,
            actor=request.user,
            client=client,
            object_type="appointment",
            object_id=appointment.pk,
        )
        return Response({"appointment": _appointment_payload(appointment)}, status=201)


class AppointmentDetailView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = AppointmentSerializer

    def patch(self, request, pk):
        appointment = scope_to_user(Appointment.objects.all(), request.user).filter(pk=pk).first()
        if appointment is None:
            raise Http404()
        if request.user.is_staff_role and "client" in request.data:
            target_client = clients_for_user(request.user).filter(
                pk=request.data["client"]
            ).first()
            if target_client is None:
                raise Http404()
        if not request.user.is_staff_role:
            # A client may cancel but not reschedule or confirm.
            if set(request.data) - {"status"} or request.data.get("status") != (
                Appointment.Status.CANCELLED
            ):
                return Response({"status": "error", "detail": "Not allowed."}, status=403)
        else:
            if "client" in request.data:
                if not request.data["client"] or not clients_for_user(request.user).filter(
                    pk=request.data["client"]
                ).exists():
                    raise Http404()
            if "staff" in request.data and request.data["staff"]:
                allowed_staff = User.objects.filter(
                    pk=request.data["staff"],
                    is_active=True,
                    role__in=_STAFF_ROLE_CHOICES,
                ).exists()
                if not allowed_staff:
                    return Response(
                        {"status": "error", "detail": "Choose a practice staff member."},
                        status=400,
                    )
        serializer = AppointmentSerializer(
            appointment, data=request.data, partial=True, context={"user": request.user}
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        action = (
            AuditAction.APPOINTMENT_CANCELLED
            if appointment.status == Appointment.Status.CANCELLED
            else AuditAction.APPOINTMENT_UPDATED
        )
        record(
            action=action,
            request=request,
            actor=request.user,
            client=appointment.client,
            object_type="appointment",
            object_id=appointment.pk,
        )
        return Response({"appointment": _appointment_payload(appointment)})


class AppointmentIcsView(APIView):
    permission_classes = [PortalPermission]

    def get(self, request, pk):
        appointment = scope_to_user(Appointment.objects.all(), request.user).filter(pk=pk).first()
        if appointment is None:
            raise Http404()
        payload = build_ics(appointment)
        response = HttpResponse(payload, content_type="text/calendar; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="appointment-{pk}.ics"'
        return response


def _appointment_payload(appointment: Appointment) -> dict:
    return {
        "id": str(appointment.pk),
        "client": str(appointment.client_id),
        "staff": str(appointment.staff_id) if appointment.staff_id else None,
        "start_utc": appointment.start.astimezone(UTC).isoformat(),
        "end_utc": appointment.end.astimezone(UTC).isoformat(),
        "start_accra": appointment.start.astimezone(ACCRA).isoformat(),
        "end_accra": appointment.end.astimezone(ACCRA).isoformat(),
        "mode": appointment.mode,
        "status": appointment.status,
        "notes": appointment.notes,
    }


__all__ = ["TaskSerializer", "AppointmentSerializer", "StaffPermission", "uuid"]
