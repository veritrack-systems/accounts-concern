from django.conf import settings
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView

from contact.views import BookingView, ContactView, health
from tax.views import CalendarTaxRuleList


def api_root(_request):
    return JsonResponse({"service": "practice-api", "health": "/health/"})


urlpatterns = [
    path("", api_root, name="root"),
    path("health/", health, name="health"),
    # Phase 1 public endpoints.
    path("api/contact/", ContactView.as_view(), name="contact"),
    path("api/bookings/", BookingView.as_view(), name="booking"),
    path("api/tax-rules/", CalendarTaxRuleList.as_view(), name="calendar-tax-rules"),
    # Phase 2 portal endpoints. All require an authenticated session.
    path("api/", include("accounts.urls")),
    path("api/", include("clients.urls")),
    path("api/", include("documents.urls")),
    path("api/", include("messaging.urls")),
    path("api/", include("tasks.urls")),
    path("api/", include("audit.urls")),
    path(settings.ADMIN_URL, admin.site.urls),
]

if settings.DEBUG:
    urlpatterns.append(path("api/schema/", SpectacularAPIView.as_view(), name="schema"))
