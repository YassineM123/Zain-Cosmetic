# Phase 12 — SaaS control plane
Central registry for separately deployed shops. Starter, Growth, Pro are provisional feature bundles, not prices. Manual subscription administration; no billing or payment collection. Registry stores organization, origins, deployment reference, plan, dates, status, token hash and audit events, not customer records or provider credentials.

## Run and onboard
Node 22+. Copy saas/.env.example to .env, configure private admin user, 24+ character password, 32+ character form secret and exact origin. npm run saas:start (localhost:8794). Put admin UI behind VPN/MFA and TLS, expose only POST /entitlement to managed instances via HTTPS, with ingress rate limits. Generate a distinct random instance credential with npm run saas:token, store secret privately and enter only SHA-256 in Super Admin.
1. Register distinct storefront and portal HTTPS origins, deployment reference and contract dates. Pending status blocks managed portal.
2. Provision each shop manually on its own VM or isolated deployment: separate service identity, Saleor PostgreSQL, database credentials, cache, media, worker, domains, TLS, staff files, SQLite state, backups, provider and Meta/WABA accounts. Never reuse another tenant's database or keys. Existing Compose is local-only; do not expose fixed ports/Mailpit. Registry uniqueness is an administrative check, not proof of infrastructure isolation.
3. Configure branding, catalogue, policies, consent and shipping. Build storefront separately for each origin; current design assumes cosmetics in Tunisia/TND. Set tenant unified/.env SAAS_REGISTRY_URL, SAAS_TENANT, SAAS_INSTANCE_TOKEN and UNIFIED_ORIGIN matching registered portal origin. Run original services and private portal. Verify actual isolation, backups, checkout, public APIs and provider configuration, enter evidence reference and activate. No automatic provisioning.
4. Every authenticated portal request checks entitlement; effective rights = staff permissions intersect active plan. Expiry (inclusive UTC date), suspension, wrong token or registry outage blocks portal. No grace cache. Plan changes and rotation apply on next request. Standalone deployments remain unchanged when all three variables absent.
5. Suspension gates unified staff portal only; storefront sales, direct Saleor, public APIs/webhooks and underlying services continue. Direct staff routes must remain private. Full suspension requires separately approved infrastructure/ingress policy. Clients controlling infrastructure can bypass local gating. No automated billing.

## Branding
Build-time VITE_BRAND_* name, wordmark, subtitle, tagline, description and social links; defaults preserve Zain. See branding.env.example. Review all assets, legal pages and transactional/provider templates before resale; existing Zain artwork and server templates are not automatically replaced. No theme editor or DNS/TLS automation. Registry name appears in portal navigation.

## Acceptance
Run npm test, npm run build and browser/schema CI. Validate two real isolated staging deployments, cross-tenant denial, provider credentials, separate domains, backup/restore and subscription transitions before sales. No real tenant infrastructure or billing created by code tests. Back up registry separately from tenants, encrypted off-host. See ops/README.md.

For a different brand name, unspecified social links are omitted rather than pointing to Zain. All public variables must be reviewed before building. Tenant portals are not a substitute for physical deployment isolation.
