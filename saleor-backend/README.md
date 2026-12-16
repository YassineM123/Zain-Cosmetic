# Local Saleor 3.23 setup

## Perfume catalogue intake

The perfume manifest is `catalog/perfumes.json`. Reconcile it against the complete
staff-visible Saleor catalogue before applying any change:

```powershell
python saleor-backend/catalog/import_perfumes.py reconcile --output catalog-report.json
python saleor-backend/catalog/import_perfumes.py apply
```

`reconcile` is read-only. `apply` refuses name/SKU conflicts, leaves exact existing
products untouched, and creates new entries with the configured TND variants and
stock. Entries marked `status: "draft"` remain unpublished. A product without a
validated local image is also forced to draft; arbitrary Google-result URLs must not
be placed in the manifest. Keep unclear screenshot labels in `unresolvedReferences`
until the exact fragrance and reusable product media are confirmed.

The Compose stack is for local development, not public hosting. Published ports bind to localhost. The dashboard in `../saleor` is unchanged.

From this directory, copy these example files only when the corresponding real file does not exist:

- `.env.example` → `.env`
- `common.env.example` → `common.env`
- `backend.env.example` → `backend.env`

Set a strong local PostgreSQL password in `.env` and the same URL-encoded password in `backend.env`'s DATABASE_URL. Replace SECRET_KEY with a unique random secret. Existing database volumes must keep their current credentials until a planned password rotation; changing the Compose variable does not change an existing PostgreSQL user's password. Never overwrite existing environment files or reset an existing database.

```sh
docker compose config --quiet
docker compose up -d db cache mailpit
docker compose run --rm api python3 manage.py migrate
docker compose up -d api worker
```

For a new database, create a staff administrator with `docker compose run --rm api python3 manage.py createsuperuser`. Do not load sample data into a real shop. Configure the active channel, TND currency, published products, stock, Tunisia delivery zone and rates, and allow unpaid orders for COD via the existing dashboard.

The local storefront API is http://localhost:8000/graphql/. The local dashboard can use the same endpoint and mailpit is available at http://localhost:8025. If Vite chooses a different port, update ALLOWED_GRAPHQL_ORIGINS before testing.

Before production: use a separate hardened deployment with HTTPS, private database/cache networking, approved hosts and origins, secret management, real email, backup/restore checks, rate limiting and monitoring. Verify a complete test order on a staging channel before exposing checkout to customers.
