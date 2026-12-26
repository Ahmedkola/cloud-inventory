from pathlib import Path

from django import forms

from .models import Product
from .services import MAX_STOCK


IMAGE_EXTENSIONS = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}


class ProductForm(forms.ModelForm):
    class Meta:
        model = Product
        fields = ["sku", "name", "reorder_level", "image"]

    def clean_image(self):
        image = self.cleaned_data["image"]
        if "image" in self.files:
            if image.size > 5 * 1024 * 1024:
                raise forms.ValidationError("Choose an image no larger than 5 MB.")
            if image.content_type not in IMAGE_EXTENSIONS:
                raise forms.ValidationError("Choose a JPEG, PNG, WebP, or GIF image.")
            image.name = Path(image.name).with_suffix(IMAGE_EXTENSIONS[image.content_type]).name
        return image

    def save_existing(self):
        # Updating metadata must never write a stale copy of the stock quantity.
        self.instance.save(update_fields=[*self.Meta.fields, "updated_at"])
        return self.instance


class AdjustmentForm(forms.Form):
    delta = forms.IntegerField(min_value=-MAX_STOCK, max_value=MAX_STOCK)
