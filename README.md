# Cloud Inventory

Cloud Inventory is a local stock management app. Django handles authentication, permissions, products, stock history, and CSV export. React renders the inventory workspace, and Tailwind styles it. SQLite stores the data for the local app and first deployment lab.

## Run locally

The project was tested with Python 3.14 and Node.js 24. Run these commands from the repository root.

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Open <http://127.0.0.1:8000/> and sign in with your Django account. Django admin is at <http://127.0.0.1:8000/admin/>. For frontend edits, run `npm --prefix frontend run watch` in a second terminal and refresh the page after each rebuild. Django serves the app and its assets on the same origin.

If you are opening the existing lab checkout, the sample database already has an `inventory-admin` superuser. Set its password using `python manage.py changepassword inventory-admin` from the active virtual environment.

## Try the inventory workflow

1. Choose **Add product** and enter a unique SKU, name, and reorder level. A new product starts at zero. You can attach a JPEG, PNG, WebP, or GIF up to 5 MB.
2. Choose **Adjust stock** on the product row. Enter `12` to receive 12 units or `-3` to remove 3 units. A removal that would bring the quantity below zero is rejected.
3. Open **Low stock** to see products whose quantity is less than or equal to their reorder level.
4. Choose **Export CSV**. The download contains either the full catalog or the low-stock list, depending on the open view. The name and SKU search filters the on-screen table.
5. Open **Django admin → Stock movements** to see who adjusted a product, by how much, and when.

Any active signed-in user can view inventory and export it. A staff user also needs the corresponding Django permission to add, change, or delete products, or the **Can add stock movement** permission to adjust quantities. Superusers have all these permissions. Deleting a product also deletes its movement history.

## Follow a request through the code

| File | Responsibility |
| --- | --- |
| `frontend/src/main.jsx` | React screens and forms. Requests use Django's session cookie and send the CSRF token on changes. |
| `inventory/urls.py` | Routes for the workspace, sessions, products, images, CSV, and health. |
| `inventory/views.py` | Checks permissions, validates form submissions, and returns data to React. |
| `inventory/models.py` | Defines the product catalog and signed stock movements in SQLite. |
| `inventory/services.py` | Updates quantities and creates movement records in a single transaction. A conditional database update checks the allowed stock range and applies the delta together. |

For example, **Adjust stock** sends a signed delta to Django. Django checks the staff permission, validates the delta, and calls `adjust_stock`. If the update succeeds, React reloads the product list. If it fails, the dialog shows the validation error.

## Checks and deployment lab

```bash
python manage.py test
curl -i http://127.0.0.1:8000/health/
```

The health endpoint returns HTTP 200 and `{"status":"ok"}` without credentials.

The repository includes Gunicorn, psycopg, and the S3 storage dependencies. When moving to the deployment lab, build the frontend before running `python manage.py collectstatic` and configure static serving for that output. Set `DJANGO_DEBUG=0`, `DJANGO_SECRET_KEY`, and `DJANGO_ALLOWED_HOSTS` in the deployment environment. Keep the SQLite file and media directory on persistent storage. Keep development settings for local use only.

When switching to PostgreSQL, use `select_for_update()` inside the stock transaction if an adjustment needs to read and validate state before writing across multiple operations. The current single conditional database update handles a stock delta without a separate locked read.
