from django.urls import path

from . import views

app_name = "clients"

urlpatterns = [
    path("clients/", views.ClientListCreateView.as_view(), name="list-create"),
    path("clients/<uuid:pk>/", views.ClientDetailView.as_view(), name="detail"),
    path("clients/<uuid:pk>/companies/", views.ClientCompanyView.as_view(), name="companies"),
    path(
        "companies/<uuid:pk>/",
        views.ClientCompanyDetailView.as_view(),
        name="company-detail",
    ),
    path("memberships/", views.MembershipListView.as_view(), name="memberships"),
    path(
        "memberships/<uuid:pk>/",
        views.MembershipDetailView.as_view(),
        name="membership-detail",
    ),
    path("assignments/", views.StaffAssignmentView.as_view(), name="assignments"),
    path("assignments/<uuid:pk>/", views.StaffAssignmentView.as_view(), name="assignment-detail"),
    path("client-requests/", views.ClientRequestView.as_view(), name="client-requests"),
    path(
        "client-requests/<uuid:pk>/",
        views.ClientRequestDetailView.as_view(),
        name="client-request-detail",
    ),
]
