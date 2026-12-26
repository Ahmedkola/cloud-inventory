from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from .models import Product, StockMovement

MAX_STOCK = 2_147_483_647


@transaction.atomic
def adjust_stock(*, product_id, delta, user):
    if not delta or abs(delta) > MAX_STOCK:
        raise ValidationError("Enter a nonzero whole number within the supported range.")

    # The database checks the range and increments in the same UPDATE.
    updated = Product.objects.filter(
        pk=product_id,
        quantity__gte=max(0, -delta),
        quantity__lte=min(MAX_STOCK, MAX_STOCK - delta),
    ).update(quantity=F("quantity") + delta, updated_at=timezone.now())
    if not updated:
        raise ValidationError("The adjustment would take stock outside the supported range or the product no longer exists.")

    StockMovement.objects.create(product_id=product_id, delta=delta, user=user)
