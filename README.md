# Zain Cosmetic - E-Commerce Dashboard

A full-stack e-commerce management system built on the **Saleor platform**. Features a professional product dashboard, order management, customer analytics, and multi-channel sales integration.

**Tech Stack**: TypeScript • React • Vite • Node.js • GraphQL • Tailwind CSS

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
└── saleor-backend/               # (Not in this repo - separate project)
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
VITE_API_URL=https://your-saleor-instance.com/graphql/
VITE_SALEOR_API_TOKEN=your-api-token
VITE_APP_VERSION=0.0.1
```

4. **Start development server**
```bash
pnpm run dev
```

Server runs at `http://localhost:9000`

## Configuration

### Environment Variables

**Key variables** (`.env.local`):
- `VITE_API_URL` - Saleor GraphQL endpoint
- `VITE_SALEOR_API_TOKEN` - Admin API token with required permissions
- `VITE_APP_VERSION` - Application version

See `saleor/docs/configuration.md` for complete options.

### Connecting to Saleor

1. Get your Saleor GraphQL endpoint
2. Create an admin app token via Saleor dashboard
3. Assign required permissions (manage products, orders, etc.)
4. Add credentials to `.env.local`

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
- Verify `VITE_API_URL` is correct
- Check API token permissions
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
