# Phase 13 — Release validation and production readiness

## Automated release gates

The GitHub Actions workflow now validates both independently versioned applications.

### Storefront and service layer (Node 22)
- Clean lockfile install, dependency audit, complete root unit tests and production storefront build.
- Syntax checks for Marketing, CRM, Intelligence, Customer Service, Logistics, Agentic AI, Unified Portal and SaaS registry.
- Docker Compose configuration validation.
- Local Saleor 3.23 database migrations, API startup and live GraphQL query.
- GraphQL schema validation and mobile storefront checkout browser test.
- Unified Portal and SaaS Super Admin browser tests.

### Saleor Dashboard (Node 24 / pnpm 11.13.1)
- Frozen-lockfile installation and dependency audit.
- Complete Jest unit-test suite, not just the new analytics tests.
- Lint-rule tests, TypeScript strict checks, non-mutating ESLint and Prettier checks.
- Production Dashboard build, including generated GraphQL operations.

## Performance and overload checks

- The root test suite includes a 128-request localhost burst against the shared request guard. It verifies the configured eight-request concurrency ceiling, 503 back-pressure for excess requests, recovery after the burst, and reports p95 response latency.
- This is a process-level overload-safety check, not a production capacity benchmark. Before launch, run a representative load test against the provisioned staging stack and record p95/p99 latency, error rate, CPU/memory, database connections and reverse-proxy rate-limit behavior.

## Scope and known data boundaries

- Home analytics loads up to 2,000 orders and 1,000 customer records. The UI must retain its partial-data warnings when the cap is reached.
- The Home Analytics new-customer metric is shop-wide account creation, not channel-attributed acquisition.
- Product Insights reads a capped order history covering the selected period and its previous comparison period. New/returning buyer classification therefore describes observed history, not a guaranteed lifetime-first purchase.
- Cross-channel product revenue is shown in each channel's own currency; amounts must not be summed across different currencies.
- Product variant stock is derived from the stock quantities returned by Saleor. Validate warehouse allocation rules and stock behavior on the real store before using replenishment recommendations operationally.

## SaaS production acceptance — manual gates

The central SaaS registry is a control plane, not an automatic infrastructure provisioner. Before selling subscriptions:
1. Provision two independent staging tenants on separate service identities and isolated databases, media, cache, staff credentials, provider tokens and backup destinations.
2. Prove cross-tenant denial using actual HTTP/API access, not only registry unit tests.
3. Validate tenant DNS, HTTPS, reverse-proxy authentication, ingress rate limits, MFA for Super Admin and restricted direct access to each module.
4. Run checkout, order lifecycle, CRM, Meta/WABA, email and logistics tests with approved staging credentials.
5. Test subscription creation, activation, plan change, expiry, token rotation, suspension and registry outage against both deployed tenants.
6. Complete encrypted off-host backup and restore drills; document RPO/RTO and incident response.
7. Review privacy notices, customer consent, retention/deletion, regional legal obligations and staff access.
8. Approve billing and tax handling separately. Starter/Growth/Pro are feature bundles only; no payment collection or automatic invoicing is implemented.

## Release decision

A successful CI workflow establishes code-level and local integration validation. Production launch remains blocked until the manual acceptance gates above are evidenced by the business owner and infrastructure operator. Do not describe local Compose or the SaaS registry alone as a production multi-tenant deployment.

- Product Insights applies the correct minor-unit precision per channel when comparing channels with different currencies; each channel's revenue is formatted using its own currency.

The dependency audit is a blocking release gate for high and critical advisories in both the root Node application and the Saleor Dashboard. Security updates must be reflected in committed lockfiles and retested on the resulting main commit.

The Dashboard retains its 21-day package maturity policy. Only the exact patched versions of `cross-spawn`, `source-map-js` and `ws` are exempted because the audit confirms that the security fixes are newer than the maturity window. No vulnerability IDs are suppressed by pnpm audit configuration.
