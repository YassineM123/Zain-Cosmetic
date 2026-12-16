# Zain Cosmetic - E-Commerce Dashboard

A full-stack e-commerce management system built on the **Saleor platform**. Features a professional product dashboard, order management, customer analytics, and multi-channel sales integration.

**Tech Stack**: TypeScript • React • Vite • Node.js • GraphQL • Tailwind CSS

## Quick Start — run everything with one command

On Windows, from the repository root:

```bash
npm start
```

This runs [start-all.ps1](start-all.ps1), which starts Docker Desktop if needed, then each part below, and opens the storefront in the browser. It is safe to run again: anything already running is left alone.

| Part | Address |
| --- | --- |
| Storefront | http://localhost:5173 |
| Admin dashboard | http://localhost:9002 |
| Saleor GraphQL API | http://localhost:8000/graphql/ |
| Test mailbox (Mailpit) | http://localhost:8025 |

**First time only**, before `npm start`:

1. Install Node.js 24, pnpm (`corepack enable`) and Docker Desktop.
2. Configure the backend and create its database and admin account: [saleor-backend/README.md](saleor-backend/README.md).
3. Copy the root `.env.example` to `.env.local`, then run `npm ci`.
4. Configure, install and build the dashboard. Copy `saleor/.env.template` to `saleor/.env`, then run:
   ```bash
   cd saleor
   pnpm install
   pnpm run build:local
   ```
   Run `build:local` again after changing dashboard code.

**Optional services** start with the same command once they have a `.env` file. Copy the `.env.example` in the service's folder to `.env` and fill it in by following the linked guide. Services without a `.env` are skipped.

| Service | Default port |
| --- | --- |
| [marketing-server](marketing-server/README.md) | 8787 |
| [crm](crm/README.md) | 8788 |
| [intelligence](intelligence/README.md) | 8789 |
| [customer-service](customer-service/README.md) | 8790 |
| [logistics](logistics/README.md) | 8791 |
| [agentic](agentic/README.md) | 8792 |
| [unified](unified/README.md) | 8793 |
| [saas](saas/README.md) | 8794 |

**To stop:** close the minimized command windows, then run `docker compose -f saleor-backend/docker-compose.yml stop`. Your data is kept.

## Storefront — Phase 1

The root React/Vite storefront reads the published catalogue, prices and variant IDs from Saleor, in TND. The browser uses the public GraphQL API only; no admin or app credentials belong in a frontend environment file.

1. Configure the local backend using [saleor-backend/README.md](saleor-backend/README.md).
2. Copy the root `.env.example` to `.env.local` and set the public API endpoint and channel slug.
3. Run `npm ci`, then `npm run dev` at the root (port 5173).
4. Run `npm test` for the storefront tests and `npm run build` for production compilation. Dashboard tests remain separate in `saleor/`.

The selected Saleor channel must be active, use TND, contain published products with priced variants and stock, and allow unpaid orders for cash on delivery. A delivery method covering Tunisia must be configured. The checkout presents the server-calculated amount before completion and never reports success without an order ID/number. Customer email and postal code are required; the old generated email and hardcoded postal code have been removed.

Production deployment requires HTTPS, a public API URL (never localhost), approved origins, a secret store, backups, rate limits and SPA fallback routing. This branch is not a production deployment. Catalogue data and order creation must still be verified against a configured Saleor instance.

## Storefront — Phase 2

The storefront adds catalogue search, price sorting, in-stock filtering and browser-local protection against repeat order attempts after an uncertain response. Review the [Phase 2 operations and staging acceptance checklist](saleor-backend/phase-2-operations.md) before enabling live orders.

## Marketing Intelligence — Phase 3

Consent-based Meta Pixel events, order attribution, paid-order Conversions API and a protected standalone marketing dashboard. See [setup and acceptance](marketing-server/README.md). All server credentials stay outside Vite; the service is opt-in and independent of the storefront.

## Social Commerce & CRM — Phase 4

Optional standalone staff inbox for Meta messaging, CRM contacts, Saleor order history and draft creation. See [CRM setup and acceptance](crm/README.md). No new credentials are required for the existing storefront.

## Artificial Intelligence — Phase 5

Guided catalogue recommendations and a protected staff intelligence dashboard for read-only stock alerts, demand forecasts and optional model-generated summaries. See [setup and acceptance](intelligence/README.md).

## Optimization & Industrialization — Phase 6

See [operational hardening, backup/recovery and commercial deployment checklist](ops/README.md). Existing services and database schema are preserved.

## Customer Experience — Phase 7

Customer accounts and order history use Saleor authentication, with local favorites and a separate support/consent service. See [customer setup and acceptance](customer-service/README.md).

## Smart Logistics — Phase 8

Confirmed shipments, signed carrier updates, optional paid-order booking bridge, consent-based WhatsApp utility notifications and return requests. See [logistics setup and acceptance](logistics/README.md).

## Agentic AI — Phase 9

Persistent reviewed sales and ads missions, optional campaign pause and catalogue-grounded conversational recommendations. See [Agentic AI setup and acceptance](agentic/README.md).

## Unified Dashboard — Phase 10

Private Zain Business Suite portal, common navigation, individual module permissions, operational overview and staff action audit. See [setup and acceptance](unified/README.md).

## Business Intelligence & Data Science — Phase 11

Dynamic period comparison, documented cost coverage, marketing and logistics analytics, separate RFM/forecast/replenishment page. See [definitions and setup](analytics/README.md).

## SaaS Control Plane — Phase 12

Central tenant registry, manual subscription plans, per-instance entitlement checks and isolated deployment onboarding. See [setup and boundaries](saas/README.md).

## Overview

Zain Cosmetic is built on top of **Saleor**, a modern GraphQL-powered e-commerce platform. This repository extends Saleor's admin dashboard with customizations for cosmetics business operations.

## Key Features

- 📊 **Product Management** - Catalog, SKUs, pricing, variants
- 🛒 **Order Management** - Order processing, fulfillment, tracking
- 👥 **Customer Management** - Customer profiles, purchase history
- 📈 **Analytics Dashboard** - Sales metrics, trends, revenue reports
- 🌍 **Multi-channel** - Integration with multiple sales channels
- 🏪 **Channel Management** - Separate storefronts and pricing
- 💳 **Payment Integration** - Multiple payment processor support
- 📦 **Inventory** - Stock management and tracking
- 🔐 **User Roles** - Granular permission system
- 🌐 **Internationalization** - Multi-language support

## Tech Stack

### Frontend (Admin Dashboard)
- **React** 18-19.x
- **TypeScript** 5.x
- **Vite** - Lightning-fast build tool
- **Tailwind CSS** 4.x - Utility-first styling
- **GraphQL** - Query language (via Apollo)
- **Playwright** - E2E testing

### Backend (Saleor Platform)
- **Python** 3.x
- **Django** - Web framework
- **GraphQL** - API layer
- **Celery** - Task queue
- **PostgreSQL** - Database

### Deployment
- **Node.js** 24.x - Recommended for build tools
- **PNPM** - Package manager (via corepack)
- **Vercel/Netlify** - Frontend hosting (optional)

## Project Structure

```
.
├── start-all.ps1                 # Starts the whole project (npm start)
├── saleor/                       # Saleor admin dashboard
│   ├── src/
│   │   ├── components/           # Reusable React components
│   │   ├── pages/                # Page-level components
│   │   ├── graphql/              # GraphQL queries/mutations
│   │   ├── hooks/                # Custom React hooks
│   │   ├── styles/               # Global styles
│   │   └── configuration/        # App config & settings
│   │
│   ├── docs/                     # Developer documentation
│   │   ├── configuration.md      # Environment setup
│   │   ├── deployment.md         # Deployment guide
│   │   └── error-tracking.md     # Sentry integration
│   │
│   ├── .changeset/               # Changelog management
│   ├── .env.template             # Environment template
│   └── vite.config.js            # Vite configuration
│
└── saleor-backend/               # Local Saleor Docker configuration
```

## Installation & Setup

### Prerequisites

- **Node.js** 24.x or higher
- **PNPM** (via corepack) or npm
- **Saleor instance** (local, staging, or cloud)
- **API credentials** (GraphQL endpoint, access token)

### Getting Started

1. **Clone the repository**
```bash
git clone https://github.com/YassineM123/Zain-Cosmetic.git
cd Zain-Cosmetic/saleor
```

2. **Install dependencies**
```bash
pnpm install
# or npm install
```

3. **Configure environment**
```bash
cp .env.template .env.local
```

Edit `.env.local` with your Saleor instance details:
```env
API_URL=http://localhost:8000/graphql/
APP_MOUNT_URI=/
```

4. **Start development server**
```bash
pnpm run dev
```

Server runs at `http://localhost:9000`

## Configuration

### Environment Variables

**Key variables** (`.env.local`):
- `API_URL` - Saleor GraphQL endpoint
- `APP_MOUNT_URI` - Dashboard base path

See `saleor/docs/configuration.md` for complete options.

### Connecting to Saleor

1. Get your Saleor GraphQL endpoint
2. Sign in with a staff account using the built-in Saleor authentication flow.
3. Assign only the necessary permissions in Saleor. Never put an admin or app token into a Vite/browser environment variable.

## Running the Application

### Development
```bash
pnpm run dev
```

With optional **portless** (stable HTTPS localhost):
```bash
npm install -g portless
portless
# Runs at https://dashboard.localhost
```

### Production Build
```bash
pnpm run build
```

Generates optimized build in `dist/` directory.

### Fast local dashboard (daily use)
The dev server sends every source file separately (500+ requests per page), so
it is slow to open. For everyday store administration, serve the bundled build:
```bash
cd saleor
pnpm run build:local   # after dashboard code changes (a few minutes)
pnpm run serve:local   # http://localhost:9002
```
Use `pnpm run dev` (port 9000) only while editing dashboard code.

### Testing
```bash
# Unit and integration tests
pnpm run test

# E2E tests with Playwright
pnpm run test:e2e

# Linting
pnpm run lint
```

## Key Features

### Product Management
- Create, edit, delete products
- Manage variants and attributes
- Set pricing for different channels
- Handle inventory across warehouses
- Upload product media and images

### Order Management
- View all orders with filters
- Process order fulfillment
- Mark orders as shipped/delivered
- Handle returns and refunds
- Print order documents

### Customer Management
- View customer profiles
- Order history
- Saved addresses
- Subscription management
- Customer segments

### Analytics
- Sales metrics dashboard
- Revenue trends
- Top products
- Customer acquisition cost
- Conversion rates

### Settings
- Store configuration
- Tax rules
- Shipping methods
- Payment gateways
- User roles and permissions

## Deployment

### Vercel/Netlify
```bash
pnpm run build
# Deploy dist/ folder
```

### Docker
```bash
docker build -f Dockerfile .
docker run -p 9000:9000 image-name
```

### Self-hosted
```bash
pnpm run build
# Copy dist/ to web server
# Configure reverse proxy for GraphQL endpoint
```

## Development Guide

### Code Structure
- **Components**: Reusable React components (buttons, modals, forms)
- **Pages**: Full-page components for routes
- **Hooks**: Custom React hooks for API calls and state
- **GraphQL**: Saleor API queries and mutations
- **Styles**: Tailwind CSS utilities

### Making Changes

1. **Adding a page**
   - Create new file in `src/pages/`
   - Add route in `src/components/AppRouter.tsx`
   - Implement your page component

2. **Creating a component**
   - Create in `src/components/`
   - Use TypeScript for type safety
   - Document props with JSDoc

3. **Querying Saleor**
   - Write GraphQL query in `src/graphql/`
   - Use Apollo Client hooks (`useQuery`, `useMutation`)
   - Handle loading/error states

### Testing
```bash
pnpm run test
```

Runs Jest tests for all `.test.ts` and `.test.tsx` files.

## Performance

- **Build Time**: ~30-60 seconds (Vite)
- **Bundle Size**: ~1.2 MB (gzipped)
- **Lighthouse**: 90+ scores (performance, accessibility)
- **GraphQL**: Optimized queries with caching

## Customization

### Adding Custom Fields

See `saleor/docs/configuration.md` for extending dashboard with custom attributes.

### Theming

Modify Tailwind configuration in `tailwind.config.js` to customize colors, fonts, and spacing.

### Localization

Support for multiple languages via i18n. Add translations in `src/locales/`.

## Troubleshooting

### Build issues
```bash
# Clear cache and reinstall
rm -rf node_modules pnpm-lock.yaml
pnpm install
```

### API connection errors
- Verify `API_URL` is correct
- Check staff account permissions
- Ensure CORS is configured on Saleor instance

### Performance issues
- Use Chrome DevTools to profile
- Check network tab for slow GraphQL queries
- Optimize images and assets

## Resources

- **Saleor Docs**: https://docs.saleor.io
- **GraphQL Guide**: https://graphql.org/learn/
- **React Docs**: https://react.dev
- **Tailwind CSS**: https://tailwindcss.com

## Future Improvements

- [ ] Real-time notifications
- [ ] Advanced inventory forecasting
- [ ] AI-powered product recommendations
- [ ] Automated marketing campaigns
- [ ] Advanced reporting and BI integration

## License

MIT License - Open source and free to use.

---

**Questions?** Check the docs or open an issue on GitHub.

## Phase 13 — Release validation

See [PHASE-13-RELEASE.md](PHASE-13-RELEASE.md) for the complete automated test matrix, dashboard validation, live local Saleor smoke test, security checks and production acceptance gates. A green CI run is not a substitute for live provider credentials, two independently provisioned SaaS tenants, or a production backup/restore drill.
