from django.contrib import admin

from .forms import ProductForm
from .models import Product, StockMovement


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    form = ProductForm
    fields = ("sku", "name", "reorder_level", "quantity", "updated_at")
    readonly_fields = ("quantity", "updated_at")
    list_display = ("sku", "name", "quantity", "reorder_level", "updated_at")
    search_fields = ("sku", "name")

    def save_model(self, request, obj, form, change):
        if change:
            obj.save(update_fields=["sku", "name", "reorder_level", "updated_at"])
        else:
            super().save_model(request, obj, form, change)


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ("product", "delta", "timestamp", "user")
    list_select_related = ("product", "user")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
