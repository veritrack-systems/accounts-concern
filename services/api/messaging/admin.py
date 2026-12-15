from django.contrib import admin

from .models import *  # noqa: F403

for _model in list(locals().values()):
    if hasattr(_model, "_meta") and getattr(_model._meta, "app_label", None) == "messaging":
        try:
            admin.site.register(_model)
        except admin.sites.AlreadyRegistered:
            pass
