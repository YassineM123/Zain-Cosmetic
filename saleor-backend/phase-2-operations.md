# Phase 2 — Tunisia commerce operations

This checklist uses the existing Saleor dashboard and storefront. It does not create sample products, change production data, or introduce another order management service.

## Configure before accepting customer orders

- Verify the active storefront channel uses TND and published products have correct variants, prices, media and warehouse stock.
- Confirm the channel permits unpaid orders for cash on delivery. Staff must confirm the order and mark payment received only after actual collection and reconciliation.
- Configure Tunisia shipping zones, the real carrier methods, fees, warehouse coverage and delivery restrictions agreed with each carrier. The storefront displays the eligible methods and server-calculated totals.
- Ensure real support contacts, agreed return terms, refund procedure and carrier contracts are approved by the shop owner. The storefront links to the existing Facebook page for return requests; the Saleor dashboard remains the system for processing authorized returns and refunds.

## Staging acceptance (use a dedicated test order)

1. Publish a test product in the staging TND channel; set two variants and limited stock.
2. On a mobile viewport, search without accents, filter in-stock products, sort prices and choose a variant.
3. Checkout with a genuine test address and select a configured shipping method. Confirm the reviewed total, then verify that exactly one order is created in the dashboard.
4. Check order payment/fulfillment status and stock allocation. Follow the carrier procedure to create a shipment, add actual tracking details and verify stock after fulfillment.
5. Record cash collection only when reconciled. For a test return, authorize the return, receive the product, inspect it, and process the appropriate stock/refund action in Saleor.
6. Exercise rejected stock, unavailable delivery and an interrupted completion response. On the latter, reload the storefront: it must block another confirmation until staff verifies the previous order.

The storefront's pending marker is local to the browser. It contains no customer or order identifiers and is not a server-side idempotency mechanism. Staff must check Saleor before authorizing a retry. It cannot protect against another device, cleared storage or simultaneous browser tabs.

## Release gate

Do not claim live readiness until the acceptance checks above pass against a configured Saleor instance and actual operating contacts/carrier information are verified. No carrier API or payment reconciliation integration is assumed.
