"""Messaging. Threads are tenant-scoped. Notification mail is redacted."""

from __future__ import annotations

import re

from django.conf import settings
from django.core.mail import EmailMessage
from django.db import transaction
from django.db.models import Count, OuterRef, Q, Subquery
from django.db.models.functions import Coalesce
from django.http import Http404
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import STAFF_ROLES, Role
from audit.models import AuditAction
from audit.services import record
from clients.models import Client
from clients.tenancy import (
    PortalPermission,
    StaffPermission,
    can_access_client,
    can_message,
    clients_for_user,
)
from documents.models import Document

from .models import Message, MessageAttachment, ReadReceipt, Thread

# Characters that would let stored content break out of the plain-text body.
# React escapes on render; this is for the email notification only.
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def visible_threads(user):
    """Threads a user may read or post to.

    A client contact must be a participant on the thread, not merely a member
    of the same client organisation; otherwise every contact at a company
    could read private conversations they were never added to. Practice staff
    see threads for clients in their scope, and participants always see their
    own threads even if the thread sits on a client they no longer manage.
    """
    scoped = Thread.objects.filter(client__in=clients_for_user(user))
    if user.role == Role.CLIENT:
        return scoped.filter(participants=user).distinct()
    if user.role in STAFF_ROLES:
        return Thread.objects.filter(
            Q(participants=user) | Q(client__in=clients_for_user(user))
        ).distinct()
    return Thread.objects.none()


class MessageSerializer(serializers.ModelSerializer):
    attachments = serializers.SerializerMethodField()
    sender_email = serializers.EmailField(source="sender.email", read_only=True)

    class Meta:
        model = Message
        fields = ("id", "thread", "sender", "sender_email", "body", "created_at", "attachments")
        read_only_fields = fields

    def get_attachments(self, obj):
        user = self.context.get("user")
        if user is None:
            request = self.context.get("request")
            user = getattr(request, "user", None) if request else None
        is_client = user is not None and getattr(user, "role", None) == Role.CLIENT
        items = obj.attachments.select_related("document")
        if is_client:
            items = items.filter(document__visibility=Document.Visibility.CLIENT)
        return [
            {"id": str(item.document_id), "filename": item.document.filename}
            for item in items
        ]


class ThreadSerializer(serializers.ModelSerializer):
    unread = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()

    class Meta:
        model = Thread
        fields = ("id", "client", "subject", "created_at", "updated_at", "unread", "last_message")
        read_only_fields = fields

    def get_unread(self, obj) -> int:
        # The list view annotates the count in one query. Fall back to a live
        # count for single-thread responses from other views.
        if hasattr(obj, "unread_count"):
            return obj.unread_count
        user = self.context.get("user")
        if user is None or not user.is_authenticated:
            return 0
        # Anything in this thread the caller did not send and has not read.
        return (
            obj.messages.exclude(sender=user)
            .exclude(receipts__user=user)
            .count()
        )

    def get_last_message(self, obj) -> dict | None:
        if hasattr(obj, "last_body"):
            if obj.last_body is None:
                return None
            return {
                "body": obj.last_body[:140],
                "sender_email": obj.last_sender_email,
                "created_at": obj.last_created_at,
            }
        last = obj.messages.select_related("sender").order_by("-created_at").first()
        if last is None:
            return None
        # A one-line preview is enough for a list; the body is not truncated in
        # storage, so this never changes what the thread itself shows.
        return {
            "body": last.body[:140],
            "sender_email": last.sender.email if last.sender else None,
            "created_at": last.created_at,
        }


class ThreadListView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = ThreadSerializer

    def get(self, request):
        queryset = visible_threads(request.user)
        client_id = request.query_params.get("client")
        if client_id:
            queryset = queryset.filter(client_id=client_id)
        # The sidebar badge asks for this list on every portal page render, so
        # keep it to one query: annotate the unread count and the latest-message
        # preview instead of a query per thread (and without prefetching every
        # message body on up to 200 threads).
        latest = Message.objects.filter(thread=OuterRef("pk")).order_by("-created_at")
        unread = (
            Message.objects.filter(thread=OuterRef("pk"))
            .exclude(sender=request.user)
            .exclude(receipts__user=request.user)
            .values("thread")
            .annotate(total=Count("pk"))
            .values("total")
        )
        threads = queryset.annotate(
            unread_count=Coalesce(Subquery(unread), 0),
            last_body=Subquery(latest.values("body")[:1]),
            last_sender_email=Subquery(latest.values("sender__email")[:1]),
            last_created_at=Subquery(latest.values("created_at")[:1]),
        )[:200]
        payload = ThreadSerializer(
            threads, many=True, context={"user": request.user}
        ).data
        return Response({"threads": payload})

    def post(self, request):
        client = Client.objects.filter(pk=request.data.get("client")).first()
        if client is None or not can_message(request.user, client):
            raise Http404()
        subject = str(request.data.get("subject", "")).strip()[:200]
        if not subject:
            return Response({"status": "error", "detail": "Add a subject."}, status=400)
        thread = Thread.objects.create(
            client=client, subject=subject, created_by=request.user
        )
        # The creator, plus whoever on the practice side is responsible for the
        # client, so a reply from the practice reaches a real person rather than
        # only the sender. Without this the notification on the first reply had
        # nowhere to go.
        thread.participants.add(request.user)
        thread.participants.add(*_practice_contacts(client))
        record(
            action=AuditAction.THREAD_CREATED,
            request=request,
            actor=request.user,
            client=client,
            object_type="thread",
            object_id=thread.pk,
        )
        return Response(
            {"thread": ThreadSerializer(thread, context={"user": request.user}).data},
            status=201,
        )


class ThreadDetailView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = MessageSerializer

    def get(self, request, pk):
        thread = visible_threads(request.user).filter(pk=pk).first()
        if thread is None:
            raise Http404()
        messages = thread.messages.select_related("sender").prefetch_related("attachments")
        # Reading the thread marks it read for the caller. Only messages the
        # caller did not send count, and the whole batch is written in one
        # INSERT rather than a query per message.
        unread_ids = [
            message.pk
            for message in messages
            if message.sender_id != request.user.pk
        ]
        if unread_ids:
            already = set(
                ReadReceipt.objects.filter(
                    user=request.user, message_id__in=unread_ids
                ).values_list("message_id", flat=True)
            )
            ReadReceipt.objects.bulk_create(
                [
                    ReadReceipt(message_id=pk, user=request.user)
                    for pk in unread_ids
                    if pk not in already
                ],
                ignore_conflicts=True,
            )
        record(
            action=AuditAction.THREAD_READ,
            request=request,
            actor=request.user,
            client=thread.client,
            object_type="thread",
            object_id=thread.pk,
        )
        return Response(
            {
                "thread": ThreadSerializer(thread, context={"user": request.user}).data,
                "messages": MessageSerializer(
                    messages, many=True, context={"user": request.user}
                ).data,
            }
        )


class MessageCreateView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = MessageSerializer

    def post(self, request, pk):
        thread = visible_threads(request.user).filter(pk=pk).first()
        if thread is None:
            raise Http404()
        if not can_message(request.user, thread.client):
            raise Http404()
        body = str(request.data.get("body", "")).strip()
        if not body:
            return Response({"status": "error", "detail": "Write a message."}, status=400)
        if len(body) > 20_000:
            return Response({"status": "error", "detail": "The message is too long."}, status=400)

        attachment_ids = request.data.get("attachments") or []
        attachable = Document.objects.filter(pk__in=attachment_ids, client=thread.client)
        if request.user.role == Role.CLIENT:
            # Clients only see the client-visible shelf; they cannot attach a
            # staff-only document by guessing its id.
            attachable = attachable.filter(visibility=Document.Visibility.CLIENT)
        documents = list(attachable)
        if len(documents) != len(set(map(str, attachment_ids))):
            raise Http404()

        with transaction.atomic():
            message = Message.objects.create(thread=thread, sender=request.user, body=body)
            for document in documents:
                MessageAttachment.objects.create(message=message, document=document)
            thread.save(update_fields=["updated_at"])
        record(
            action=AuditAction.MESSAGE_SENT,
            request=request,
            actor=request.user,
            client=thread.client,
            object_type="thread",
            object_id=thread.pk,
            metadata={"attachments": len(documents)},
        )
        _notify_participants(thread, message)
        return Response(
            {
                "message": MessageSerializer(
                    message, context={"user": request.user}
                ).data
            },
            status=201,
        )


def _practice_contacts(client: Client):
    """The active practice staff who should see this client's conversations.

    Partners see every client; a manager or staff member sees the clients they
    are assigned to or manage. This mirrors ``clients.tenancy.clients_for_user``
    and is used only to seed thread participants.
    """
    from django.db.models import Q as ThreadQ

    from accounts.models import Role, User
    from clients.models import StaffAssignment

    assigned = StaffAssignment.objects.filter(client=client).values("user_id")
    managed = client.assigned_manager_id
    return User.objects.filter(
        is_active=True,
        role__in=[Role.PARTNER, Role.MANAGER, Role.STAFF],
    ).filter(
        ThreadQ(role=Role.PARTNER)
        | ThreadQ(pk__in=assigned)
        | ThreadQ(pk=managed)
    )


def _notify_participants(thread: Thread, message: Message) -> None:
    """Email participants that a message arrived.

    The body contains the thread subject and a link only. It must not contain
    document contents, TINs, financial figures, or the message body.
    """
    recipients = (
        thread.participants.exclude(pk=message.sender_id)
        .filter(is_active=True)
        .values_list("email", flat=True)
    )
    recipients = [email for email in recipients if "@" in (email or "")]
    if not recipients:
        return
    subject = f"New portal message: {_sanitize(thread.subject)}"
    body = (
        "A new message is waiting in the client portal.\n\n"
        "For security, message contents are not included in email. "
        f"Sign in to read it: {settings.PORTAL_BASE_URL}/portal/messages\n"
    )
    EmailMessage(
        subject=subject,
        body=body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=recipients,
    ).send(fail_silently=True)


def _sanitize(value: str) -> str:
    return _CONTROL.sub("", value or "")[:200]


__all__ = ["StaffPermission", "Role", "can_access_client"]
