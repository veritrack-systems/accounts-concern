"""Messaging. Threads are tenant-scoped. Notification mail is redacted."""

from __future__ import annotations

import re

from django.conf import settings
from django.core.mail import EmailMessage
from django.db import transaction
from django.http import Http404
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role
from audit.models import AuditAction
from audit.services import record
from clients.models import Client
from clients.tenancy import (
    PortalPermission,
    StaffPermission,
    can_access_client,
    can_message,
    scope_to_user,
)
from documents.models import Document

from .models import Message, MessageAttachment, ReadReceipt, Thread

# Characters that would let stored content break out of the plain-text body.
# React escapes on render; this is for the email notification only.
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


class MessageSerializer(serializers.ModelSerializer):
    attachments = serializers.SerializerMethodField()
    sender_email = serializers.EmailField(source="sender.email", read_only=True)

    class Meta:
        model = Message
        fields = ("id", "thread", "sender", "sender_email", "body", "created_at", "attachments")
        read_only_fields = fields

    def get_attachments(self, obj):
        attachments = obj.attachments.select_related("document")
        request = self.context.get("request")
        if request and request.user.role == Role.CLIENT:
            attachments = attachments.filter(document__visibility=Document.Visibility.CLIENT)
        return [
            {"id": str(item.document_id), "filename": item.document.filename}
            for item in attachments
        ]


class ThreadSerializer(serializers.ModelSerializer):
    class Meta:
        model = Thread
        fields = ("id", "client", "subject", "created_at", "updated_at")
        read_only_fields = fields


class ThreadListView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = ThreadSerializer

    def get(self, request):
        queryset = scope_to_user(Thread.objects.all(), request.user)
        if request.user.role == Role.CLIENT:
            queryset = queryset.filter(participants=request.user)
        client_id = request.query_params.get("client")
        if client_id:
            queryset = queryset.filter(client_id=client_id)
        return Response({"threads": ThreadSerializer(queryset[:200], many=True).data})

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
        thread.participants.add(request.user)
        record(
            action=AuditAction.THREAD_CREATED,
            request=request,
            actor=request.user,
            client=client,
            object_type="thread",
            object_id=thread.pk,
        )
        return Response({"thread": ThreadSerializer(thread).data}, status=201)


class ThreadDetailView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = MessageSerializer

    def get(self, request, pk):
        queryset = scope_to_user(Thread.objects.all(), request.user)
        if request.user.role == Role.CLIENT:
            queryset = queryset.filter(participants=request.user)
        thread = queryset.filter(pk=pk).first()
        if thread is None:
            raise Http404()
        messages = thread.messages.select_related("sender").prefetch_related("attachments")
        # Reading the thread marks it read for the caller.
        for message in messages:
            if message.sender_id != request.user.pk:
                ReadReceipt.objects.get_or_create(message=message, user=request.user)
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
                "thread": ThreadSerializer(thread).data,
                "messages": MessageSerializer(
                    messages, many=True, context={"request": request}
                ).data,
            }
        )


class MessageCreateView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = MessageSerializer

    def post(self, request, pk):
        queryset = scope_to_user(Thread.objects.all(), request.user)
        if request.user.role == Role.CLIENT:
            queryset = queryset.filter(participants=request.user)
        thread = queryset.filter(pk=pk).first()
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
        documents_queryset = Document.objects.filter(pk__in=attachment_ids, client=thread.client)
        if request.user.role == Role.CLIENT:
            documents_queryset = documents_queryset.filter(
                visibility=Document.Visibility.CLIENT
            )
        documents = list(documents_queryset)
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
        return Response({"message": MessageSerializer(message).data}, status=201)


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
