from django.urls import path

from . import views

app_name = "documents"

urlpatterns = [
    path("documents/", views.DocumentListCreateView.as_view(), name="list-create"),
    path("documents/<uuid:pk>/", views.DocumentDetailView.as_view(), name="detail"),
    path("documents/<uuid:pk>/download/", views.DocumentDownloadView.as_view(), name="download"),
    path("documents/<uuid:pk>/versions/", views.DocumentVersionView.as_view(), name="versions"),
    path("document-requests/", views.ClientDocumentRequestListView.as_view(), name="requests"),
    path(
        "document-requests/items/<uuid:pk>/fulfil/",
        views.DocumentRequestFulfilView.as_view(),
        name="request-fulfil",
    ),
]
