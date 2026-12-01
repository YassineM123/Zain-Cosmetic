# Phase 6 — Production readiness and commercial deployment

## Implemented
- Existing end-to-end mobile and Saleor GraphQL schema tests remain mandatory in CI. Operational tests cover overload/recovery, error redaction, SQLite WAL snapshots, manifest tampering and runaway catalogue pagination.
- Storefront requests time out after 15 seconds; caller cancellation remains respected. Catalogue pagination fails closed above 250 pages (5,000 products at 20/page); no partial price/stock data is returned. Cart reconciliation indexes products and product grid images load lazily.
- Staff services have process-local bounded concurrency, socket timeout and header limits. Optional `OPS_REQUEST_LOG=1` emits status and duration only, not request paths, bodies, headers or customer identity. Rate limits and per-staff authentication still belong at a trusted ingress; the services stay on localhost.
- Backup tool creates a PostgreSQL custom dump, media archive, optional CRM SQLite consistent snapshot and optional marketing conversion markers, with SHA-256 manifest verification. No secrets exported intentionally. Backup contains personal information; encrypt off-host, restrict access and set retention.

## Backup / recovery
The commands target the existing LOCAL compose stack. Do not run against production without adapting the deployment. Node 22.16+ and Docker Compose are required.
1. Create a private destination parent outside the repo. Freeze new orders, Meta webhooks and staff writes at the ingress; drain in-flight operations and stop Saleor workers and optional services. Keep db and api running for export, with no writes. Set BACKUP_MAINTENANCE=confirmed only after checking this. If a CRM or marketing service is enabled, set BACKUP_CRM_DB to its actual SQLite file and BACKUP_MARKETING_STATE to its actual state root. Missing requested state fails the backup; omission skips that service. Secrets and configuration are managed separately.
2. Example (POSIX shell, adapt paths):
```sh
BACKUP_MAINTENANCE=confirmed BACKUP_CRM_DB=crm/state/crm.sqlite BACKUP_MARKETING_STATE=marketing-server/state node ops/backup.js create /secure/backups/zain-2026-12-01
node ops/backup.js verify /secure/backups/zain-2026-12-01
```
3. Resume ingress and services after a successful export. Transfer to encrypted off-host storage. The manifest detects corruption, not malicious replacement of both data and manifest.
4. Restore only into a disposable isolated staging environment with a fresh database and media volume. Verify the manifest first. With matching Saleor/PostgreSQL versions, inspect `pg_restore --list saleor.dump`, then use `pg_restore --exit-on-error --no-owner -d <fresh_database> saleor.dump` with staging credentials. Inspect archive contents before extracting into the staging media volume. With staff services stopped, place crm.sqlite at the configured path (no old WAL/SHM files) and restore marketing markers to their correct test/live state paths. Disable outbound Meta and email until tests pass. Never overwrite the live database or reuse production credentials for a drill.
5. Check known order/catalogue counts, sample media, CRM history and conversion marker replay; document measured RPO and RTO. Only then approve a recovery procedure. No production restore was executed by this change.

## Deployment and resale gate
One deployment per shop: isolated Saleor database, media/cache, domains, app tokens, Meta accounts, CRM and marker directories, ports and backups. Never use a shared database or channel alone as a security boundary. The existing Zain branding and TND/Tunisia checkout remain intentional; rebrand and configure each client before deployment. This is not a multi-tenant SaaS implementation.
- HTTPS, reverse proxy, authenticated staff gateway with individual accounts/MFA, least-privilege tokens, webhook route exceptions with signatures/tokens, request rate limits, and private db/cache. Do not expose local Compose or Mailpit publicly.
- Configure secrets outside Git, rotate on exposure, set consent/retention policy, run dependency/security review, confirm external integrations and monitor HTTP error rate/latency.
- Staging acceptance: run `npm ci`, `npm test`, `npm run build`, browser/schema CI, test real COD checkout, actual Meta paid-order webhook and message reply, and read-only intelligence. Perform restore drill and measure p95 latency with representative catalogue and traffic. No load-test throughput or production SLA is claimed.
- Release only after business owner signs off on provider approvals, consent withdrawal, staff identity, backup drill, monitoring and deployment isolation. Existing phase limitations are documented in each module README.

Phase 7: if the customer service is enabled, freeze its writes and include BACKUP_CUSTOMER_DB pointing to customer-service/state/customer.sqlite. Restore that SQLite snapshot with the service stopped, in isolated staging, with no old WAL/SHM files.

Phase 8: freeze logistics writes and carrier webhooks during backup; set BACKUP_LOGISTICS_DB to logistics/state/logistics.sqlite if enabled. Restore with service stopped and no old WAL/SHM files. Reconcile external carrier/Meta actions before enabling webhook traffic.

Phase 9: stop the agent service, reconcile executing/uncertain missions, set BACKUP_AGENT_DB to agentic/state/missions.sqlite if enabled. Restore in isolated staging with CRM snapshot and outbound writes disabled.

Phase 10: stop unified portal before backup, include BACKUP_UNIFIED_DB pointing to unified/state/audit.sqlite; staff hash configuration and upstream secrets are provisioned separately. Restrict direct access to module staff endpoints; verify role permissions and audit after staging restore.

Phase 12: stop SaaS registry before snapshot of registry.sqlite using snapshotCrm or approved SQLite backup. Keep encrypted registry backup separate from tenant backups. Managed portals fail closed during registry maintenance. Restore in isolated staging and reconcile subscription state before exposing entitlement endpoint.
