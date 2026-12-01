from django.db.models import F, Q, Window
from django.db.models.functions import RowNumber
from django.utils import timezone
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny

from .models import TaxRule
from .serializers import CalendarTaxRuleSerializer

CALENDAR_CODES = ("vat", "nhil", "getfund", "covid-19-levy")


class CalendarTaxRuleList(ListAPIView):
    serializer_class = CalendarTaxRuleSerializer
    authentication_classes = ()
    permission_classes = (AllowAny,)
    pagination_class = None

    def get_queryset(self):
        today = timezone.localdate()
        return (
            TaxRule.objects.filter(code__in=CALENDAR_CODES, active=True, effective_from__lte=today)
            .filter(Q(effective_to__isnull=True) | Q(effective_to__gte=today))
            .annotate(
                rank=Window(
                    expression=RowNumber(),
                    partition_by=F("code"),
                    order_by=F("effective_from").desc(),
                )
            )
            .filter(rank=1)
            .order_by("code")
        )
