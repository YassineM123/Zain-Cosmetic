# Phase 10 — Zain Business Suite

Single private portal for the existing six Node staff interfaces with common navigation, overview and computed attention queue. Saleor's existing dashboard is linked externally and retains its own authentication. No separate inventory/order database, no module business logic rewritten.

## Setup
Node 22+. Copy .env.example to .env; set exact external origin (HTTPS outside localhost), and configure the upstream passwords matching the respective module .env files. Use different passwords for each upstream, all distinct from individual staff passwords. Start the original services separately using their npm scripts, then npm run unified:start. Open http://127.0.0.1:8793 locally. Unconfigured modules return 503; no mock dashboard data. A staff account requires overview and any subset of commerce, crm, marketing, intelligence, customer, logistics, agentic, audit. Module access is full module access (including its existing permitted operations); no fine-grained action permissions yet.

Generate each account record without putting the password in a command-line argument (POSIX shell example):
```sh
read -rs STAFF_PASSWORD
printf '%s' "$STAFF_PASSWORD" | node unified/staff-hash.js operator overview crm customer
unset STAFF_PASSWORD
```
Place returned JSON records in an array in unified/staff.json, mode 600, excluded from Git. Restrict file access and use unique strong passwords. Removing a user or rights requires restart. Native HTTP Basic authentication has browser-managed credentials, no built-in logout; close the private browser session. For production enforce TLS, VPN or identity gateway/MFA and ingress rate limits. Keep original staff services localhost/private; direct access bypasses the portal permissions/audit. Public storefront API and webhook paths remain routed separately to their original services; the portal refuses those routes and never forwards arbitrary destinations, credentials or cookies. Saleor admin permissions must be managed separately. Do not expose the portal on the storefront origin.

The portal forwards only allowlisted module routes, checks module permission on every request and verifies exact origin for POST; original CSRF and business validation still apply. Per-user audit records the forwarded POST path, module, time and response status, never form data or provider credentials. It does not prove individual business operations succeeded; ambiguous responses require reconciliation in module/provider. Audit SQLite is separate, include BACKUP_UNIFIED_DB. Staff with explicit audit permission can review the last 100 entries at /audit. Other staff cannot access the journal. A global failed-sign-in throttle is a secondary safeguard; per-client ingress throttling is required.

## Overview
Read-only SQLite counts from existing CRM, support, logistics and mission databases; paths must point to same shop. No new DB created for missing sources. Optional Saleor app read access and Meta ads_read supply 7 complete UTC days of order and advertising metrics. Saleor current paid gross, UTM attribution and Meta account timezone caveats apply. Source failure/absence is explicitly indicated; no fabricated values. Alert center is computed on refresh (open tickets, returns, shipments, CRM actions, agent approvals/uncertainty). It is not a realtime push notification or a persistent read/unread inbox. No new BI forecast or profit calculation in this phase.

## Acceptance
npm test and npm run build; CI tests gateway allowlist, per-user rights, origin/CSRF forwarding, navigation, audit and unavailable states, plus previous storefront browser/schema suite. In staging verify each real upstream, separate Saleor login and roles, execute a test action via gateway, verify audit, proxy form redirects, TLS/ingress restrictions and backup restoration. No live infrastructure/credentials or production actions used during code validation.

Phase 11: grant explicit bi and/or ds permissions (all aggregate commerce data, including cost metrics for BI). Read analytics/README.md for definitions and cost ledger. These permissions are independent of module rights; grant only to authorized analysts.

Phase 12: managed subscription mode checks central entitlement on each authenticated portal request. Staff rights intersect plan rights. Configure all three SAAS_* variables. See saas/README.md. Standalone mode remains unchanged.
