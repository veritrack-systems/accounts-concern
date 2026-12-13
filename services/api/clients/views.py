from django.http import Http404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Role, User
from audit.models import AuditAction
from audit.services import record
from clients.tenancy import (
    ElevatedPermission,
    PartnerPermission,
    PortalPermission,
    StaffPermission,
    can_access_client,
    clients_for_user,
)

from .models import Client, ClientCompany, ClientMembership, ClientRequest, StaffAssignment


class ClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Client
        fields = (
            "id",
            "display_name",
            "type",
            "status",
            "assigned_manager",
            "created_at",
        )
        read_only_fields = ("id", "created_at")


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = ClientCompany
        fields = (
            "id",
            "client",
            "legal_name",
            "reg_no",
            "tin",
            "vat_no",
            "year_end",
            "industry",
            "currency",
        )
        read_only_fields = ("id",)


class MembershipSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    name = serializers.CharField(source="user.name", read_only=True)
    client_name = serializers.CharField(source="client.display_name", read_only=True)

    class Meta:
        model = ClientMembership
        fields = (
            "id",
            "user",
            "client",
            "email",
            "name",
            "client_name",
            "can_upload",
            "can_message",
        )
        read_only_fields = ("id",)


class StaffAssignmentSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    name = serializers.CharField(source="user.name", read_only=True)
    client_name = serializers.CharField(source="client.display_name", read_only=True)

    class Meta:
        model = StaffAssignment
        fields = ("id", "user", "client", "email", "name", "client_name")
        read_only_fields = ("id",)


class ClientListCreateView(APIView):
    permission_classes = [PortalPermission]

    def get(self, request):
        queryset = clients_for_user(request.user).order_by("display_name")
        return Response({"clients": ClientSerializer(queryset, many=True).data})

    def post(self, request):
        # Creating a client is a tenancy action: Partner only, deny by default.
        if not request.user.is_partner:
            raise Http404()
        serializer = ClientSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        client = serializer.save()
        record(
            action=AuditAction.CLIENT_CREATED,
            request=request,
            actor=request.user,
            client=client,
            object_type="client",
            object_id=client.pk,
        )
        return Response({"status": "ok", "client": ClientSerializer(client).data}, status=201)


class ClientDetailView(APIView):
    permission_classes = [PortalPermission]

    def get(self, request, pk):
        client = clients_for_user(request.user).filter(pk=pk).first()
        if client is None:
            raise Http404()
        return Response({"client": ClientSerializer(client).data})

    def patch(self, request, pk):
        if not request.user.is_staff_role:
            raise Http404()
        client = clients_for_user(request.user).filter(pk=pk).first()
        if client is None:
            raise Http404()
        serializer = ClientSerializer(client, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record(
            action=AuditAction.CLIENT_UPDATED,
            request=request,
            actor=request.user,
            client=client,
            object_type="client",
            object_id=client.pk,
            metadata={"fields": sorted(serializer.validated_data)},
        )
        return Response({"client": ClientSerializer(client).data})


class ClientCompanyView(APIView):
    permission_classes = [PortalPermission]

    def get(self, request, pk):
        client = clients_for_user(request.user).filter(pk=pk).first()
        if client is None:
            raise Http404()
        companies = ClientCompany.objects.filter(client=client)
        return Response({"companies": CompanySerializer(companies, many=True).data})

    def post(self, request, pk):
        if not request.user.is_staff_role:
            raise Http404()
        client = clients_for_user(request.user).filter(pk=pk).first()
        if client is None:
            raise Http404()
        payload = {**request.data, "client": str(client.pk)}
        serializer = CompanySerializer(data=payload)
        serializer.is_valid(raise_exception=True)
        company = serializer.save()
        return Response({"company": CompanySerializer(company).data}, status=201)


class MembershipListView(APIView):
    permission_classes = [StaffPermission]

    def get(self, request):
        queryset = ClientMembership.objects.select_related("user", "client")
        allowed = clients_for_user(request.user)
        queryset = queryset.filter(client__in=allowed)
        client_id = request.query_params.get("client")
        if client_id:
            queryset = queryset.filter(client_id=client_id)
        return Response({"memberships": MembershipSerializer(queryset, many=True).data})

    def post(self, request):
        from rest_framework import serializers as drf_serializers

        data = request.data
        client = clients_for_user(request.user).filter(pk=data.get("client")).first()
        if client is None:
            raise Http404()
        try:
            user = User.objects.get(pk=data.get("user"), role=Role.CLIENT)
        except (User.DoesNotExist, ValueError, TypeError):
            raise Http404() from None
        membership, created = ClientMembership.objects.get_or_create(
            user=user, client=client, defaults={"can_upload": True, "can_message": True}
        )
        if created:
            record(
                action=AuditAction.MEMBERSHIP_GRANTED,
                request=request,
                actor=request.user,
                client=client,
                object_type="membership",
                object_id=membership.pk,
                metadata={"role": user.role},
            )
        _ = drf_serializers
        return Response({"membership": MembershipSerializer(membership).data}, status=201)


class StaffAssignmentView(APIView):
    permission_classes = [ElevatedPermission]

    def get(self, request):
        queryset = StaffAssignment.objects.select_related("user", "client")
        queryset = queryset.filter(client__in=clients_for_user(request.user))
        return Response({"assignments": StaffAssignmentSerializer(queryset, many=True).data})

    def post(self, request):
        client = clients_for_user(request.user).filter(pk=request.data.get("client")).first()
        if client is None:
            raise Http404()
        user = User.objects.filter(pk=request.data.get("user"), role__in=[
            Role.MANAGER, Role.STAFF
        ]).first()
        if user is None:
            raise Http404()
        assignment, created = StaffAssignment.objects.get_or_create(user=user, client=client)
        if created:
            record(
                action=AuditAction.CLIENT_ASSIGNMENT_CHANGED,
                request=request,
                actor=request.user,
                client=client,
                object_type="assignment",
                object_id=assignment.pk,
                metadata={"assigned_role": user.role},
            )
        return Response({"assignment": StaffAssignmentSerializer(assignment).data}, status=201)

    def delete(self, request, pk):
        assignment = (
            StaffAssignment.objects.filter(pk=pk)
            .filter(client__in=clients_for_user(request.user))
            .first()
        )
        if assignment is None:
            raise Http404()
        record(
            action=AuditAction.CLIENT_ASSIGNMENT_CHANGED,
            request=request,
            actor=request.user,
            client=assignment.client,
            object_type="assignment",
            object_id=assignment.pk,
            metadata={"removed": True},
        )
        assignment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClientRequestView(APIView):
    """Staff create a document/information request; the client sees it."""

    permission_classes = [PortalPermission]

    def get(self, request):
        queryset = ClientRequest.objects.filter(
            client__in=clients_for_user(request.user)
        ).select_related("client")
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
                        "created_at": item.created_at,
                    }
                    for item in queryset
                ]
            }
        )

    def post(self, request):
        if not request.user.is_staff_role:
            raise Http404()
        client = clients_for_user(request.user).filter(pk=request.data.get("client")).first()
        if client is None:
            raise Http404()
        serializer = ClientRequestSerializer(data={**request.data, "client": str(client.pk)})
        serializer.is_valid(raise_exception=True)
        item = serializer.save(created_by=request.user)
        record(
            action=AuditAction.DOCUMENT_REQUESTED,
            request=request,
            actor=request.user,
            client=client,
            object_type="client_request",
            object_id=item.pk,
        )
        return Response({"request": ClientRequestSerializer(item).data}, status=201)


class ClientRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClientRequest
        fields = ("id", "client", "title", "description", "due_date", "status")
        read_only_fields = ("id", "status")


# Re-export the permission used by tests and other apps.
__all__ = ["PartnerPermission", "can_access_client"]
