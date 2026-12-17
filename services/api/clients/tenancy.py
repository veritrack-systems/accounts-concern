"""Tenant scoping and deny-by-default permissions.

Every client-owned endpoint uses ``scope_to_user`` on its queryset and one of
``ClientObjectPermission`` / ``StaffObjectPermission``. Cross-tenant access
returns 404, never 403, so an attacker cannot confirm an object exists.
"""

from __future__ import annotations

import contextlib

from django.db import connection, transaction
from django.db.models import Q, QuerySet
from rest_framework import permissions

from accounts.models import Role, User
from config.middleware import set_rls_context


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
    """Authenticated, active, (for staff) MFA-enrolled, and (for clients) verified.

    Delegates to ``accounts.auth.can_use_portal`` so the gate and the session
    endpoint that describes it share one definition. Imported inside the method
    because ``accounts.auth`` imports this module.
    """

    message = "The portal is not available for this account yet."

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False
        from accounts.auth import can_use_portal

        return can_use_portal(request.user)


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


@contextlib.contextmanager
def rls_scope(user: User):
    """Run the enclosed queries with the RLS session context set for ``user``.

    Used by the middleware for ordinary requests and by views that resolve a
    user *after* the middleware ran (login, MFA verification, session restore):
    at that point the middleware saw an anonymous request, so the FORCEd
    policies would otherwise hide every client-scoped row.
    """
    if connection.vendor != "postgresql":
        yield
        return
    with transaction.atomic():
        previous = RlsSessionMiddleware._current_settings()
        try:
            set_rls_context(user, [])
            client_ids = [
                str(cid) for cid in clients_for_user(user).values_list("pk", flat=True)
            ]
            set_rls_context(user, client_ids)
            yield
        finally:
            RlsSessionMiddleware._restore(previous)


class RlsSessionMiddleware:
    """Set the PostgreSQL session variables the RLS policies read.

    RLS is FORCEd on the client-owned tables (migration 0003), so every query
    that touches them must run inside a transaction carrying the caller's
    ``app.client_ids``. The application filters every queryset too, so a
    missing context is deny-all rather than a leak. The first ``set_config``
    call provides ``app.user_id`` (and an empty client list) so the
    membership/assignment queries in ``clients_for_user`` can resolve the
    caller's scope; the second sets the resolved ids. The prior values are
    restored before returning so a pooled connection is not left scoped to one
    tenant.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        user = getattr(request, "user", None)
        if (
            user is None
            or not getattr(user, "is_authenticated", False)
            or not getattr(user, "is_active", False)
        ):
            return self.get_response(request)
        with rls_scope(user):
            return self.get_response(request)

    @staticmethod
    def _current_settings() -> tuple[str, str]:
        if connection.vendor != "postgresql":
            return "", ""
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT coalesce(current_setting('app.user_id', true), ''), "
                "coalesce(current_setting('app.client_ids', true), '')"
            )
            row = cursor.fetchone()
        return (row[0] or "", row[1] or "") if row else ("", "")

    @staticmethod
    def _restore(previous: tuple[str, str]) -> None:
        if connection.vendor != "postgresql":
            return
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT set_config('app.user_id', %s, true), "
                "set_config('app.client_ids', %s, true)",
                [previous[0], previous[1]],
            )


class ClientObjectPermission(PortalPermission):
    """Object-level check that resolves to 404 for unauthorised clients."""

    def has_object_permission(self, request, view, obj):
        client = getattr(obj, "client", None) or obj
        return can_access_client(request.user, client)


def client_scoped_viewset(viewset):
    """Mixin for DRF viewsets bound to client-owned models."""
    viewset.permission_classes = (PortalPermission,)
    return viewset
