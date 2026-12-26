from django.urls import path

from . import views

urlpatterns = [
    path("", views.index, name="inventory"),
    path("health/", views.health, name="health"),
    path("api/session/", views.session, name="session"),
    path("api/session/logout/", views.sign_out, name="sign-out"),
    path("api/products/", views.products, name="products"),
    path("api/products/export/", views.export_csv, name="export-csv"),
    path("api/products/<int:pk>/", views.product_detail, name="product-detail"),
    path("api/products/<int:pk>/adjust/", views.product_adjust, name="product-adjust"),
    path("api/products/<int:pk>/image/", views.product_image, name="product-image"),
]
