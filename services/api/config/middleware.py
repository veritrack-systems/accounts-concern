from django.conf import settings
from django.http import HttpResponseForbidden

from contact.security import client_ip


class AdminIpAllowlistMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        allowed = settings.ADMIN_ALLOWED_IPS
        if allowed and request.path.startswith(f"/{settings.ADMIN_URL}"):
            if client_ip(request) not in allowed:
                return HttpResponseForbidden("Forbidden")
        return self.get_response(request)
