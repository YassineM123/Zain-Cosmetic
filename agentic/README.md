# Phase 9 — Agentic AI

A separate staff dashboard with persistent missions and event history. Analysis is explicitly initiated, then a proposal is reviewed, approved or rejected, and execution separately confirmed. External writes are reserved atomically, never retried after ambiguous results. An interrupted executing mission requires provider reconciliation; it is not automatically restarted. No scheduler or general autonomous tool access.

## Run
Node 22+, copy .env.example to .env, configure strong distinct secrets and exact storefront origin. Run npm run agent:start; staff interface http://127.0.0.1:8792/agent-admin, username admin. Vite proxies /agent-api during development. Production expose only /agent-api/beauty with TLS, rate limits and privacy notice. Restrict staff dashboard to VPN/individual auth, no public access. Optional model key stays server-side. No model receives staff credentials. Staff uses explicit anonymized product preferences, never raw CRM transcripts. Public questions require opt-in; simple email/phone/URL checks are not full PII detection; users must not enter personal or medical details. No chat history stored server-side. External model retention terms must be reviewed.

## Beauty
The model selects a maximum of 3 allowlisted variant IDs from available public Saleor catalogue candidates and fixed clarification categories; output is validated, no arbitrary AI text or actions. Price and availability are rendered from current storefront data. Without model configuration the assistant uses catalogue matching and identifies that source. No medical diagnosis or claims. Candidate set limited to 40; a match is not guaranteed.

## Sales
Point AGENT_CRM_DB at existing CRM SQLite, configure channel credentials, Saleor public catalogue, optional model. Staff selects contact, summarizes preferences without personal data and generates a draft reply. Approve exact stored proposal, then execute explicitly. Rechecks 24-hour window, latest conversation and price/stock, reserves CRM action and sends through existing Meta connector. No automatic outreach, order creation, or raw message ingestion by AI. Uncertain results are recorded in both systems; reconcile in CRM/provider. Existing CRM manual workflow remains available.

## Ads
Read real TND Meta spend and Saleor paid-order attribution for selected dates, apply user-defined spend threshold and target ROAS; proposal marks campaigns for review, not proven unprofitable. No invented conversions or net profit. Ads pause is OFF by default. To enable, explicitly set AGENT_ALLOW_AD_PAUSE=yes and distinct authorized META_AD_WRITE_TOKEN. Staff chooses exact campaign on approval; execution checks account ID and ACTIVE status, requests PAUSED, re-reads status. No spend increase, creation, automatic budget changes or resume. Review attribution lag, COD and refunds manually before approval. No external actions were executed by this change.

## Acceptance
Run npm test, npm run build, existing GraphQL/mobile CI. In staging connect actual Saleor, test model output, sales approval/rejection/stale message, test Meta channel and Ads Manager using a dedicated test campaign; verify pause and recovery manually. Protect mission state and CRM data, include BACKUP_AGENT_DB in backup, freeze agents and reconcile uncertain external actions before restore. Shared admin password is only staging baseline; individual staff authentication/audit identity required for production.
