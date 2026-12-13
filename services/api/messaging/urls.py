from django.urls import path

from . import views

app_name = "messaging"

urlpatterns = [
    path("threads/", views.ThreadListView.as_view(), name="threads"),
    path("threads/<uuid:pk>/", views.ThreadDetailView.as_view(), name="thread"),
    path("threads/<uuid:pk>/messages/", views.MessageCreateView.as_view(), name="messages"),
]
