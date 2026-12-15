from django.urls import path

from . import views

app_name = "tasks"

urlpatterns = [
    path("tasks/", views.TaskListView.as_view(), name="list"),
    path("tasks/<uuid:pk>/", views.TaskDetailView.as_view(), name="detail"),
    path("appointments/", views.AppointmentListView.as_view(), name="appointments"),
    path("appointments/<uuid:pk>/", views.AppointmentDetailView.as_view(), name="appointment"),
    path("appointments/<uuid:pk>/ics/", views.AppointmentIcsView.as_view(), name="appointment-ics"),
]
