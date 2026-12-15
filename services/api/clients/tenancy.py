"""Tenant scoping and deny-by-default permissions.

Every client-owned endpoint uses ``scope_to_user`` on its queryset and one of
``ClientObjectPermission`` / ``StaffObjectPermission``. Cross-tenant access
returns 404, never 403, so an attacker cannot confirm an object exists.
"""

from __future__ import annotations

from django.db.models import Q, QuerySet
from rest_framework import permissions

from accounts.models import Role, User


def clients_for_user(user: User) -> QuerySet:
    """The clients a user may see.

    - Partner: every client.
    - Manager: clients they are assigned to, plus clients they manage.
    - Staff: clients they are assigned to.
    - Client: clients they hold a membership for.
    """
    from clients.models import Client, ClientMembership, StaffAssignment

    if not getattr(user, "is_authenticated", False) or not user.is_active:
        return Client.objects.none()
    if user.role == Role.PARTNER:
        return Client.objects.all()
    if user.role == Role.MANAGER:
        assigned = StaffAssignment.objects.filter(user=user).values("client_id")
        managed = Client.objects.filter(assigned_manager=user).values("id")
        return Client.objects.filter(
            Q(id__in=assigned) | Q(id__in=managed)
        ).distinct()
    if user.role == Role.STAFF:
        assigned = StaffAssignment.objects.filter(user=user).values("client_id")
        return Client.objects.filter(id__in=assigned)
    memberships = ClientMembership.objects.filter(user=user).values("client_id")
    return Client.objects.filter(id__in=memberships)


def can_access_client(user: User, client) -> bool:
    if client is None:
        return False
    return clients_for_user(user).filter(pk=client.pk).exists()


def can_upload(user: User, client) -> bool:
    """Clients may upload only where their membership allows it; staff may upload."""
    from clients.models import ClientMembership

    if not can_access_client(user, client):
        return False
    if user.role != Role.CLIENT:
        return True
    membership = ClientMembership.objects.filter(user=user, client=client).first()
    return bool(membership and membership.can_upload)


def can_message(user: User, client) -> bool:
    from clients.models import ClientMembership

    if not can_access_client(user, client):
        return False
    if user.role != Role.CLIENT:
        return True
    membership = ClientMembership.objects.filter(user=user, client=client).first()
    return bool(membership and membership.can_message)


def scope_to_user(queryset: QuerySet, user: User, *, field: str = "client") -> QuerySet:
    """Restrict a client-owned queryset to the user's authorised clients."""
    return queryset.filter(**{f"{field}__in": clients_for_user(user)})


def require_mfa(user: User) -> bool:
    """Staff cannot use the portal without a second factor."""
    if user.role == Role.CLIENT:
        return True
    return user.has_mfa


class IsAuthenticatedAndActive(permissions.BasePermission):
    message = "Sign in to continue."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active)


class PortalPermission(IsAuthenticatedAndActive):
    """Authenticated, active, and (for staff) MFA-enrolled."""

    message = "A second factor is required before you can use the portal."

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return require_mfa(request.user)


class StaffPermission(PortalPermission):
    message = "This area is for practice staff."

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.is_staff_role


class ElevatedPermission(StaffPermission):
    """Partner or Manager."""

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.is_elevated


class PartnerPermission(StaffPermission):
    message = "This area is for partners."

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        return request.user.is_partner


class ClientObjectPermission(PortalPermission):
    """Object-level check that resolves to 404 for unauthorised clients."""

    def has_object_permission(self, request, view, obj):
        client = getattr(obj, "client", None) or obj
        return can_access_client(request.user, client)


def client_scoped_viewset(viewset):
    """Mixin for DRF viewsets bound to client-owned models."""
    viewset.permission_classes = (PortalPermission,)
    return viewset
