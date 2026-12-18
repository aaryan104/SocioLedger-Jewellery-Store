# React storefront

## Setup
```bash
npm install
cp .env.example .env
npm run dev
```

The frontend expects the FastAPI backend at http://localhost:8000 by default. Set VITE_API_URL to the deployed backend URL when needed.

## Pages
- / — storefront home
- /products — live catalogue with search and group filters
- /product/:id — design details
- /cart — browser-persisted cart
- /checkout — demo checkout
- /order-success — demo order confirmation

The checkout creates a local demo order only; it does not collect payment.
