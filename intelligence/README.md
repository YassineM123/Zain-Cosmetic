# Phase 5 — Zain Intelligence

The storefront `/beauty-assistant` is a guided recommendation assistant, not a generative chatbot. It matches explicit category, free-text catalogue terms and budget against live available TND variants. No data is stored or transmitted to a model; no diagnosis, invented ingredients or automated purchases.

The protected read-only staff service runs stock and demand agents using the existing Saleor API. Forecast: 28 complete UTC dates, unique currently paid non-canceled/non-draft orders by creation date; zero-fill days; 7-day projection using the 28-day mean; last 7 days held out against the first 21-day mean for MAE. Suppress projections under 10 paid orders. This is a baseline, not a validated predictive ML model, and excludes refund adjustments and seasonality. Stock flags tracked variants with channel availability <=5, not physical inventory or reorder quantities.

## Run

Node 22+, copy `.env.example` to `.env`, set strong unique password (16+ chars) and form secret (32+ chars), configure read-only Saleor credentials for orders/products, channel, and HTTPS except local. From root:
```sh
npm run intelligence:start
```
Open http://127.0.0.1:8789 with username admin and configured password. Keep behind HTTPS and staff-only access controls/rate limits if exposed. No database changes or credentials in Vite. Optional OPENAI_API_KEY and OPENAI_MODEL enable an explicit staff-generated French summary through Chat Completions. Only aggregate counts are sent; no product names, customer identifiers or messages. Generated output is escaped and advisory, never executes an action.

## Acceptance

Run npm test and npm run build, then the existing browser/schema CI. On staging verify the catalogue assistant and actual read-only Saleor reports; compare the 28-day total and stock against dashboard exports. Configure the optional model and validate output before operational use. No provider credentials, live data or external model run are assumed. The assistant is not a conversational LLM; fully generative public chat and autonomous write actions are outside this implementation.
