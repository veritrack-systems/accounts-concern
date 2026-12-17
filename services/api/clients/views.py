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
        # The client is always taken from the URL by the view, never from the
        # request body. Otherwise a staff user could create a company on one
        # client's endpoint but attach it to another tenant.
        read_only_fields = ("id", "client")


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
        # A membership links one user to one client; neither end can be moved
        # by a PATCH. Changing the client would silently grant access to a
        # different tenant.
        read_only_fields = ("id", "user", "client")


class MembershipUpdateSerializer(serializers.ModelSerializer):
    """Only the per-client permissions are editable after the grant."""

    class Meta:
        model = ClientMembership
        fields = ("can_upload", "can_message")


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
        company = serializer.save(client=client)
        record(
            action=AuditAction.CLIENT_UPDATED,
            request=request,
            actor=request.user,
            client=client,
            object_type="client_company",
            object_id=company.pk,
            metadata={"created": True},
        )
        return Response({"company": CompanySerializer(company).data}, status=201)


class ClientCompanyDetailView(APIView):
    """Edit or remove one company belonging to a client the caller can reach."""

    permission_classes = [StaffPermission]

    def _company(self, request, pk):
        company = (
            ClientCompany.objects.select_related("client")
            .filter(pk=pk, client__in=clients_for_user(request.user))
            .first()
        )
        if company is None:
            raise Http404()
        return company

    def patch(self, request, pk):
        company = self._company(request, pk)
        serializer = CompanySerializer(company, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record(
            action=AuditAction.CLIENT_UPDATED,
            request=request,
            actor=request.user,
            client=company.client,
            object_type="client_company",
            object_id=company.pk,
            metadata={"fields": sorted(serializer.validated_data)},
        )
        return Response({"company": CompanySerializer(company).data})

    def delete(self, request, pk):
        company = self._company(request, pk)
        client = company.client
        object_id = company.pk
        company.delete()
        record(
            action=AuditAction.CLIENT_UPDATED,
            request=request,
            actor=request.user,
            client=client,
            object_type="client_company",
            object_id=object_id,
            metadata={"deleted": True},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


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
        # Granting client access is an assignment action: managers and
        # partners only, matching the `manage_assignments` capability the UI
        # gates the control on. A plain staff member sees 404, not a hint.
        if not request.user.is_elevated:
            raise Http404()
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
        return Response({"membership": MembershipSerializer(membership).data}, status=201)


class MembershipDetailView(APIView):
    """Change the per-client permissions on a membership, or revoke it."""

    permission_classes = [ElevatedPermission]

    def _membership(self, request, pk):
        membership = (
            ClientMembership.objects.select_related("user", "client")
            .filter(pk=pk, client__in=clients_for_user(request.user))
            .first()
        )
        if membership is None:
            raise Http404()
        return membership

    def patch(self, request, pk):
        membership = self._membership(request, pk)
        serializer = MembershipUpdateSerializer(membership, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        changed = sorted(serializer.validated_data)
        serializer.save()
        record(
            action=AuditAction.MEMBERSHIP_GRANTED,
            request=request,
            actor=request.user,
            client=membership.client,
            object_type="membership",
            object_id=membership.pk,
            metadata={"updated": True, "fields": changed},
        )
        return Response({"membership": MembershipSerializer(membership).data})

    def delete(self, request, pk):
        membership = self._membership(request, pk)
        client = membership.client
        user_email = membership.user.email
        object_id = membership.pk
        membership.delete()
        record(
            action=AuditAction.MEMBERSHIP_REVOKED,
            request=request,
            actor=request.user,
            client=client,
            object_type="membership",
            object_id=object_id,
            metadata={"email": user_email},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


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


class ClientRequestStatusSerializer(serializers.ModelSerializer):
    """Staff close a request as fulfilled or cancelled; it never reopens."""

    status = serializers.ChoiceField(
        choices=[ClientRequest.Status.FULFILLED, ClientRequest.Status.CANCELLED]
    )

    class Meta:
        model = ClientRequest
        fields = ("status",)


class ClientRequestDetailView(APIView):
    """Staff-only status transition for a client document request."""

    permission_classes = [StaffPermission]

    def patch(self, request, pk):
        item = (
            ClientRequest.objects.select_related("client")
            .filter(pk=pk, client__in=clients_for_user(request.user))
            .first()
        )
        if item is None:
            raise Http404()
        serializer = ClientRequestStatusSerializer(item, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        record(
            action=AuditAction.CLIENT_REQUEST_UPDATED,
            request=request,
            actor=request.user,
            client=item.client,
            object_type="client_request",
            object_id=item.pk,
            metadata={"status": item.status},
        )
        return Response({"request": ClientRequestSerializer(item).data})


# Re-export the permission used by tests and other apps.
__all__ = ["PartnerPermission", "can_access_client"]
