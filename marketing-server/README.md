# Zain Marketing Intelligence — Phase 3

Optional standalone service, no new runtime packages. The store works without Meta credentials. Do not use real credentials in test fixtures or VITE_ variables (except public Pixel ID).

## Configure
- Root .env.local: VITE_META_PIXEL_ID (public Meta dataset/pixel ID); restart/build Vite. Configure the same ID server-side.
- Copy marketing-server/.env.example to marketing-server/.env. Set strong independent admin password and webhook token, Saleor app token (MANAGE_ORDERS), the public Graph API version supported by your app, ad account ID without act_, read-only ads token (ads_read), and CAPI token. Use a TND Meta account and TND Saleor channel.
- npm run marketing:start; open http://127.0.0.1:8787 using username admin and the configured password. Run behind HTTPS, authentication and rate limits in production; bind stays local. Persist and back up state; run a single instance until a shared durable idempotency store exists.
- Ads URL parameters: utm_source={{site_source_name}}&utm_id={{campaign.id}}. Only Meta numeric campaign IDs are accepted, stored per session after consent and copied to checkout metadata. Verify Saleor copies checkout metadata to orders in staging.
- Create an async ORDER_FULLY_PAID webhook in the Saleor local app with target HTTPS marketing-service/webhooks/saleor and custom Authorization header Bearer <SALEOR_WEBHOOK_TOKEN>. Use subscription:
  `subscription { event { ... on OrderFullyPaid { __typename issuedAt order { id } } } }`
  The service re-reads the order using its server token; it does not trust client-submitted prices or payment status. Verify the actual webhook shape via Saleor dry run. It responds non-2xx for retryable failures; stable event ID and single-instance persistent markers prevent ordinary retries after acknowledgement. An ambiguous provider response may still be retried; Meta deduplication is time-limited.
- Set META_TEST_EVENT_CODE for Events Manager test mode; test and live delivery markers are separated. For COD, browser emits OrderPlaced (custom) after real order creation; server emits Purchase only after full payment and consent. No browser Purchase is emitted; no double-counting from this integration. Website Pixel tracks PageView, ViewContent, AddToCart and InitiateCheckout after explicit consent.
- Review privacy notice, local requirements and data retention before going live. User data is hashed server-side for matching; hashing is not anonymization. No contact data is stored by this service. Consent withdrawal is browser-local; establish a process for revoking server-side consent on outstanding orders. Do not activate live tracking until this process is operational.

## Dashboard
Actual Meta campaign spend/impressions/clicks and Saleor orders created in the selected period, current payment status, declared UTM attribution, paid gross revenue, ROAS and CPA. Unattributed orders appear separately. Gross revenue after ads is not net profit; excludes product costs, shipping costs, refunds and other expenses. No conversion budget changes or ad creation. No invented data if API fails.

## Acceptance
npm test; npm run build; CI mobile browser/schema checks; verify real Saleor TND catalogue/checkout, metadata transfer, Meta Pixel test events with consent/refusal and withdrawal, one paid staging order via authenticated webhook and duplicate webhook replay. Check Meta spend against Ads Manager and Saleor order totals. Credentials and live staging order are prerequisites not stored in Git.
