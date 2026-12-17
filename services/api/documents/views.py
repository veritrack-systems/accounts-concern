from urllib.parse import quote

from django.http import Http404, HttpResponse
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role
from audit.models import AuditAction
from audit.services import record
from clients.models import Client
from clients.tenancy import PortalPermission, StaffPermission, can_access_client, scope_to_user

from .models import Document, DocumentCategory
from .serializers import DocumentSerializer, DocumentVersionSerializer, UploadSerializer
from .services import (
    download_url,
    new_version,
    read_document_bytes,
    record_view,
    upload_document,
)
from .storage import UploadRejected, read_download_token


def _visible_documents(user):
    queryset = scope_to_user(Document.objects.select_related("client"), user)
    if user.role == Role.CLIENT:
        queryset = queryset.filter(visibility=Document.Visibility.CLIENT)
    return queryset


class DocumentListCreateView(APIView):
    permission_classes = [PortalPermission]
    parser_classes = [MultiPartParser, FormParser]
    serializer_class = DocumentSerializer

    def get(self, request):
        queryset = _visible_documents(request.user)
        client_id = request.query_params.get("client")
        if client_id:
            queryset = queryset.filter(client_id=client_id)
        category = request.query_params.get("category")
        if category:
            queryset = queryset.filter(category=category)
        return Response({"documents": DocumentSerializer(queryset[:200], many=True).data})

    def post(self, request):
        # The RLS session context is established by RlsSessionMiddleware for
        # the whole request; clearing it here would make the INSERT invisible
        # to the FORCEd policy.
        serializer = UploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        client = Client.objects.filter(pk=data["client"]).first()
        if client is None or not can_access_client(request.user, client):
            raise Http404()
        if data["category"] not in DocumentCategory.values:
            return Response({"status": "error", "detail": "Unknown category."}, status=400)
        try:
            document = upload_document(
                user=request.user,
                client=client,
                upload=data["file"],
                filename=data["file"].name,
                content_type=data["file"].content_type or "application/octet-stream",
                category=data["category"],
                folder=data.get("folder", ""),
                visibility=(
                    Document.Visibility.CLIENT
                    if request.user.role == Role.CLIENT
                    else data.get("visibility", Document.Visibility.CLIENT)
                ),
                request=request,
            )
        except UploadRejected as rejected:
            return Response(
                {"status": "error", "detail": rejected.message}, status=rejected.status
            )
        return Response(
            {"status": "ok", "document": DocumentSerializer(document).data},
            status=status.HTTP_201_CREATED,
        )


class DocumentDetailView(APIView):
    permission_classes = [PortalPermission]
    serializer_class = DocumentSerializer

    def get(self, request, pk):
        queryset = _visible_documents(request.user)
        document = queryset.filter(pk=pk).first()
        if document is None:
            raise Http404()
        record_view(document, user=request.user, request=request, download=False)
        payload = DocumentSerializer(document).data
        payload["download_url"] = download_url(document, user=request.user)
        return Response({"document": payload})

    def delete(self, request, pk):
        if not request.user.is_staff_role:
            raise Http404()
        document = _visible_documents(request.user).filter(pk=pk).first()
        if document is None:
            raise Http404()
        from .storage import get_store

        store = get_store()
        # A version chain is one logical document. Removing any node removes
        # every descendant and every ancestor, and their encrypted objects,
        # so a deletion cannot leave an orphaned earlier version reachable.
        chain = []
        pending = list(document.versions.all())
        while pending:
            version = pending.pop()
            chain.append(version)
            pending.extend(version.versions.all())
        ancestor = document.previous
        while ancestor is not None:
            chain.append(ancestor)
            ancestor = ancestor.previous
        for item in chain:
            store.delete(item.storage_key)
        store.delete(document.storage_key)
        record(
            action=AuditAction.DOCUMENT_DELETED,
            request=request,
            actor=request.user,
            client=document.client,
            object_type="document",
            object_id=document.pk,
        )
        for item in chain:
            item.delete()
        document.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class DocumentVersionView(APIView):
    permission_classes = [StaffPermission]
    parser_classes = [MultiPartParser, FormParser]
    serializer_class = DocumentVersionSerializer

    def post(self, request, pk):
        document = _visible_documents(request.user).filter(pk=pk).first()
        if document is None:
            raise Http404()
        serializer = DocumentVersionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            version = new_version(
                user=request.user,
                document=document,
                upload=serializer.validated_data["file"],
                content_type=serializer.validated_data["file"].content_type,
                request=request,
            )
        except UploadRejected as rejected:
            return Response({"status": "error", "detail": rejected.message}, status=rejected.status)
        return Response(
            {"status": "ok", "document": DocumentSerializer(version).data},
            status=status.HTTP_201_CREATED,
        )


class DocumentDownloadView(APIView):
    """Streams decrypted bytes through the API. The token is single-purpose and
    expires in ``DOCUMENT_SIGNED_URL_TTL`` seconds (five minutes).

    Authentication is by membership; the signed token binds the request to a
    document and user, and the API still re-checks access.
    """

    permission_classes = [PortalPermission]

    def get(self, request, pk):
        token = request.query_params.get("token", "")
        pair = read_download_token(token) if token else None
        if (
            pair is None
            or pair[0] != str(pk)
            or pair[1] != str(request.user.pk)
        ):
            return Response({"status": "error", "detail": "This link has expired."}, status=403)
        document = _visible_documents(request.user).filter(pk=pk).first()
        if document is None:
            raise Http404()
        try:
            content = read_document_bytes(document)
        except Exception:
            return Response(
                {"status": "error", "detail": "The file is not available."}, status=502
            )
        record_view(document, user=request.user, request=request, download=True)
        response = HttpResponse(content, content_type=document.content_type)
        safe_name = (
            document.filename.replace('"', "").replace("\r", "").replace("\n", "")
            or "document"
        )
        # RFC 5987 filename* plus an ASCII fallback; CR/LF and quotes are
        # stripped above so the header cannot be split.
        ascii_name = safe_name.encode("ascii", "ignore").decode() or "document"
        response["Content-Disposition"] = (
            f'attachment; filename="{ascii_name}"; '
            f"filename*=UTF-8''{quote(safe_name)}"
        )
        response["Cache-Control"] = "private, no-store"
        response["X-Content-Type-Options"] = "nosniff"
        return response


class ClientDocumentRequestListView(APIView):
    """The client's requested-documents checklist."""

    permission_classes = [PortalPermission]

    def get(self, request):
        from clients.models import ClientRequest

        queryset = scope_to_user(ClientRequest.objects.prefetch_related("items"), request.user)
        client_id = request.query_params.get("client")
        if client_id:
            queryset = queryset.filter(client_id=client_id)
        return Response(
            {
                "requests": [
                    {
                        "id": str(item.pk),
                        "client": str(item.client_id),
                        "title": item.title,
                        "description": item.description,
                        "due_date": item.due_date,
                        "status": item.status,
                        "items": [
                            {
                                "id": str(entry.pk),
                                "label": entry.label,
                                "fulfilled": entry.is_fulfilled,
                                "document": str(entry.document_id) if entry.document_id else None,
                            }
                            for entry in item.items.all()
                        ],
                    }
                    for item in queryset
                ]
            }
        )


class DocumentRequestFulfilView(APIView):
    """Attach an uploaded document to one checklist item and tick it off.

    ``DocumentRequestItem.fulfil`` and the ``document.request_fulfilled`` audit
    action existed with nothing calling them, so a requested-documents list
    could never be completed. This is the writer. The document must already
    belong to the same client, so a caller cannot satisfy their own request with
    someone else's file.
    """

    permission_classes = [PortalPermission]

    def post(self, request, pk):
        from clients.models import ClientRequest
        from documents.models import DocumentRequestItem

        item = (
            DocumentRequestItem.objects.select_related("request", "request__client")
            .filter(pk=pk, request__in=scope_to_user(ClientRequest.objects.all(), request.user))
            .first()
        )
        if item is None:
            raise Http404()
        document = (
            Document.objects.filter(pk=request.data.get("document"), client=item.request.client)
            .first()
        )
        if document is None:
            raise Http404()
        if (
            request.user.role == Role.CLIENT
            and document.visibility != Document.Visibility.CLIENT
        ):
            # A client cannot satisfy a request with a staff-only document.
            raise Http404()
        item.fulfil(document)
        record(
            action=AuditAction.DOCUMENT_REQUEST_FULFILLED,
            request=request,
            actor=request.user,
            client=item.request.client,
            object_type="document_request_item",
            object_id=item.pk,
            metadata={"document": str(document.pk)},
        )
        return Response({"status": "ok", "item": {"id": str(item.pk), "fulfilled": True}})
