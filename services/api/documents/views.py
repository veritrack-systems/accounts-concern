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
from config.middleware import set_rls_context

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
        set_rls_context(request.user, [])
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
                visibility=data.get("visibility", Document.Visibility.CLIENT),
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

        get_store().delete(document.storage_key)
        record(
            action=AuditAction.DOCUMENT_DELETED,
            request=request,
            actor=request.user,
            client=document.client,
            object_type="document",
            object_id=document.pk,
        )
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
        if pair is None or pair[0] != str(pk):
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
        response["Content-Disposition"] = (
            f'attachment; filename="{document.filename.replace(chr(34), "")}"'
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
                        "due_date": item.due_date,
                        "status": item.status,
                        "items": [
                            {
                                "id": str(entry.pk),
                                "label": entry.label,
                                "fulfilled": entry.is_fulfilled,
                            }
                            for entry in item.items.all()
                        ],
                    }
                    for item in queryset
                ]
            }
        )
