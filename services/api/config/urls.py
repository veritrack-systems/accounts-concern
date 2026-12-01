from django.conf import settings
from django.contrib import admin
from django.http import JsonResponse
from django.urls import path
from drf_spectacular.views import SpectacularAPIView

from contact.views import BookingView, ContactView, health
from tax.views import CalendarTaxRuleList


def api_root(_request):
    return JsonResponse({"service": "practice-api", "health": "/health/"})


urlpatterns = [
    path("", api_root, name="root"),
    path("health/", health, name="health"),
    path("api/contact/", ContactView.as_view(), name="contact"),
    path("api/bookings/", BookingView.as_view(), name="booking"),
    path("api/tax-rules/", CalendarTaxRuleList.as_view(), name="calendar-tax-rules"),
    path(settings.ADMIN_URL, admin.site.urls),
]

if settings.DEBUG:
    urlpatterns.append(path("api/schema/", SpectacularAPIView.as_view(), name="schema"))
