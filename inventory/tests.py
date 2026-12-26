from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.db import IntegrityError, transaction
from django.test import Client, TestCase
from django.urls import reverse

from .models import Product, StockMovement


class InventoryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        users = get_user_model()
        cls.reader = users.objects.create_user(username="reader")
        cls.staff = users.objects.create_user(username="staff", is_staff=True)
        cls.staff.user_permissions.add(Permission.objects.get(codename="add_stockmovement"))
        cls.product = Product.objects.create(sku="AT-01", name="Atlas", quantity=5, reorder_level=2)

    def test_sku_is_unique(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Product.objects.create(sku=self.product.sku, name="Duplicate")

    def test_health_is_public(self):
        response = self.client.get(reverse("health"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok"})

    def test_inventory_data_requires_login(self):
        for name, args in [
            ("products", []),
            ("export-csv", []),
            ("product-image", [self.product.pk]),
        ]:
            with self.subTest(route=name):
                self.assertEqual(self.client.get(reverse(name, args=args)).status_code, 401)

    def test_reader_can_read_and_export_but_cannot_adjust(self):
        self.client.force_login(self.reader)
        self.assertEqual(self.client.get(reverse("products")).status_code, 200)
        self.assertIn(b"AT-01,Atlas,5,2", self.client.get(reverse("export-csv")).content)
        url = reverse("product-adjust", args=[self.product.pk])
        self.assertEqual(self.client.post(url, {"delta": 1}).status_code, 403)

    def test_staff_requires_the_action_permission(self):
        self.client.force_login(self.staff)
        self.assertEqual(self.client.post(reverse("products"), {"sku": "AT-02"}).status_code, 403)

    def test_invalid_stock_keeps_quantity_and_history_unchanged(self):
        self.client.force_login(self.staff)
        url = reverse("product-adjust", args=[self.product.pk])
        for delta in [-6, 0, "1.5"]:
            with self.subTest(delta=delta):
                self.assertEqual(self.client.post(url, {"delta": delta}).status_code, 400)
                self.product.refresh_from_db()
                self.assertEqual(self.product.quantity, 5)
                self.assertFalse(StockMovement.objects.exists())

    def test_valid_adjustment_records_actor_and_appears_in_low_stock(self):
        self.client.force_login(self.staff)
        url = reverse("product-adjust", args=[self.product.pk])
        self.assertEqual(self.client.post(url, {"delta": -3}).status_code, 200)
        self.product.refresh_from_db()
        self.assertEqual(self.product.quantity, 2)
        movement = StockMovement.objects.get()
        self.assertEqual((movement.product, movement.delta, movement.user), (self.product, -3, self.staff))

        Product.objects.create(sku="AT-02", name="Atlas XL", quantity=9, reorder_level=1)
        response = self.client.get(reverse("products"), {"low": "1"})
        self.assertEqual([row["sku"] for row in response.json()["products"]], ["AT-01"])

    def test_session_login_requires_csrf_token(self):
        client = Client(enforce_csrf_checks=True)
        self.assertEqual(client.post(reverse("session")).status_code, 403)
