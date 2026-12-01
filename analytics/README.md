# Phase 11 — BI / Data Science

Integrated private pages /bi and /data-science on Zain Business Suite. Grant bi and ds separately in staff hash permissions. They authorize access to aggregate analytics across sources; no customer IDs rendered. No new database, model credentials, or writes. Existing Saleor and Meta configuration reused. No sample metrics in production.

BI: choose 1–93 complete UTC days; compare equal previous period or 364 days earlier (same weekdays, not calendar year). Sales measure orders created in window and currently paid, gross in TND; returns and refunds are current values, not payment-date cash flows. Paid rate is share of placed orders currently paid. Daily series includes zero days. Meta uses declared checkout UTM and account timezone. Product table compares current variants (top 100 by net sales); no inferred costs. Logistics counts return requests by creation and current shipment states, not historical delivery rate.

Historical cost ledger: optional BI_COST_FILE points to private verified JSON outside repo:
```json
{"currency":"TND","lines":{"<Saleor order line ID>":12000},"orders":{"<Saleor order ID>":3000}}
```
Values are nonnegative integer TND millimes, line costs are actual total historical cost for the full line quantity, order costs are actual variable fulfillment/payment/packaging costs excluding advertising, not shipping revenue. A zero cost must be explicitly documented. No current purchase prices substituted. Product margin = line net sale minus documented line cost, withheld for any missing cost or refunded/returned order. Contribution = line net sale minus line and order variable costs; shown only when all paid orders in cohort have complete cost coverage and no refunds/returns. No shipping revenue, fixed costs, tax settlement or advertising deducted; not net profit. Real net profit needs accounting ledger and allocation of refunds, shipping revenue, overhead and taxes. Refund totals are gross; never subtract them from net line sales. Cost ledger is read only, reconcile to accounting source before use.

DS: last 180 complete days, RFM aggregated for authenticated accounts only, guest orders excluded. Champions recency <=30 days, frequency >=3, monetary >=100 DT; loyal <=60 days and frequency >=2; new <=30 and frequency 1; at risk >60; otherwise other. Monetary = gross paid minus gross refunds. Forecast uses 56 days with 42 train/14 holdout and selects mean vs weekday mean by MAE; retrains on 56 and predicts next 7. Minimum 20 training paid orders, no guarantee. Stock recommendation = ceil(28-day paid units/day × (lead + safety)) minus available, floored at zero. Refunded/returned orders excluded; no demand signal => no recommendation. It ignores incoming stock, supplier minimums and stockout effects. Current tracked channel stock only, top 200 suggestions. No automatic purchases.

Tests are synthetic fixtures only. Run npm test and browser/schema CI; staging acceptance reconcile actual Saleor totals, Meta account currency/attribution, cost file and stock/return records. Missing source and missing costs not zero. No live dataset accessed in development.

Malformed financial source data is isolated by section; unavailable comparisons are shown as missing, not zero. The cost ledger is limited to 16 MiB. BI and DS permission checks are tested independently.
