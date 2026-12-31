from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from .models import Order


@login_required
def orders(request):
    return JsonResponse({"orders": list(Order.objects.filter(owner=request.user).values()[:50])})


@login_required
def order(request, pk):
    return JsonResponse(Order.objects.values().get(pk=pk, owner=request.user))
