import csv
from functools import wraps
from pathlib import Path

from django.contrib.auth import login, logout
from django.contrib.auth.forms import AuthenticationForm
from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.db.models import F
from django.http import FileResponse, Http404, HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404, render
from django.urls import reverse
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST, require_safe, require_http_methods

from .forms import IMAGE_EXTENSIONS, AdjustmentForm, ProductForm
from .models import Product
from .services import adjust_stock

IMAGE_TYPES = {extension: mime for mime, extension in IMAGE_EXTENSIONS.items()}

PERMISSIONS = {
    "add": "inventory.add_product",
    "edit": "inventory.change_product",
    "delete": "inventory.delete_product",
    "adjust": "inventory.add_stockmovement",
}


def can_manage(user, action):
    return user.is_staff and user.has_perm(PERMISSIONS[action])


def authenticated(view):
    @wraps(view)
    @never_cache
    def wrapped(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse({"error": "Sign in to access inventory."}, status=401)
        return view(request, *args, **kwargs)

    return wrapped


def forbidden():
    return JsonResponse({"error": "You do not have permission for this action."}, status=403)


@require_safe
@ensure_csrf_cookie
@never_cache
def index(request):
    return render(request, "inventory/index.html")


@require_safe
def health(request):
    return JsonResponse({"status": "ok"})


@require_http_methods(["GET", "POST"])
@never_cache
def session(request):
    if request.method == "POST":
        form = AuthenticationForm(request, data=request.POST)
        if not form.is_valid():
            return JsonResponse({"error": "Invalid username or password."}, status=400)
        login(request, form.get_user())

    user = request.user
    if not user.is_authenticated:
        return JsonResponse({"user": None})
    return JsonResponse({
        "user": {
            "username": user.get_username(),
            "staff": user.is_staff,
            "permissions": {action: can_manage(user, action) for action in PERMISSIONS},
        },
    })


@require_POST
@authenticated
def sign_out(request):
    logout(request)
    return JsonResponse({"user": None})


def product_data(product):
    return {
        "id": product.pk,
        "sku": product.sku,
        "name": product.name,
        "quantity": product.quantity,
        "reorder_level": product.reorder_level,
        "image": reverse("product-image", args=[product.pk]) if product.image else None,
        "updated_at": product.updated_at,
    }


def save_product(request, product=None):
    form = ProductForm(request.POST, request.FILES, instance=product)
    if not form.is_valid():
        return JsonResponse({"errors": dict(form.errors)}, status=400)

    try:
        saved = form.save_existing() if product else form.save()
    except IntegrityError:
        if not Product.objects.filter(sku=form.cleaned_data["sku"]).exclude(pk=form.instance.pk).exists():
            raise
        return JsonResponse({"errors": {"sku": ["This SKU already exists."]}}, status=400)
    return JsonResponse({"id": saved.pk}, status=200 if product else 201)


@require_http_methods(["GET", "POST"])
@authenticated
def products(request):
    if request.method == "POST":
        if not can_manage(request.user, "add"):
            return forbidden()
        return save_product(request)

    products = Product.objects.all()
    if request.GET.get("low") == "1":
        products = products.filter(quantity__lte=F("reorder_level"))
    return JsonResponse({"products": [product_data(product) for product in products]})


@require_http_methods(["POST", "DELETE"])
@authenticated
def product_detail(request, pk):
    action = "delete" if request.method == "DELETE" else "edit"
    if not can_manage(request.user, action):
        return forbidden()

    product = get_object_or_404(Product, pk=pk)
    if action == "delete":
        product.delete()
        return HttpResponse(status=204)
    return save_product(request, product)


@require_POST
@authenticated
def product_adjust(request, pk):
    if not can_manage(request.user, "adjust"):
        return forbidden()

    product = get_object_or_404(Product, pk=pk)
    form = AdjustmentForm(request.POST)
    if not form.is_valid():
        return JsonResponse({"errors": dict(form.errors)}, status=400)
    try:
        adjust_stock(product_id=product.pk, delta=form.cleaned_data["delta"], user=request.user)
    except ValidationError as error:
        return JsonResponse({"errors": {"delta": error.messages}}, status=400)
    return JsonResponse({"ok": True})


@require_safe
@authenticated
def product_image(request, pk):
    product = get_object_or_404(Product, pk=pk)
    if not product.image:
        raise Http404
    content_type = IMAGE_TYPES.get(Path(product.image.name).suffix, "application/octet-stream")
    try:
        return FileResponse(product.image.open("rb"), content_type=content_type)
    except FileNotFoundError as error:
        raise Http404 from error


def csv_cell(value):
    if isinstance(value, str) and (
        value.startswith(("\t", "\r", "\n")) or value.lstrip().startswith(("=", "+", "-", "@"))
    ):
        return "'" + value
    return value


@require_GET
@authenticated
def export_csv(request):
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = 'attachment; filename="inventory.csv"'
    writer = csv.writer(response)
    writer.writerow(["SKU", "Name", "Quantity", "Reorder level", "Updated at (UTC)"])
    products = Product.objects.all()
    if request.GET.get("low") == "1":
        products = products.filter(quantity__lte=F("reorder_level"))
    for product in products.iterator():
        writer.writerow([
            csv_cell(product.sku), csv_cell(product.name), product.quantity,
            product.reorder_level, product.updated_at.isoformat(),
        ])
    return response
