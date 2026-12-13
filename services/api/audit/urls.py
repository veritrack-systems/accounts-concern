from django.urls import path

from . import views

app_name = "audit"

urlpatterns = [
    path("audit/", views.AuditListView.as_view(), name="list"),
    path("audit/export/", views.AuditExportView.as_view(), name="export"),
    path("dashboard/", views.StaffDashboardView.as_view(), name="dashboard"),
    path("client-dashboard/", views.ClientDashboardView.as_view(), name="client-dashboard"),
]
