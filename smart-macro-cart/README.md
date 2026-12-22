# Smart Macro & Calorie Cart

A working independent **Swiggy-style food-delivery feature prototype** built for the college-student innovation challenge. It uses responsive React + TypeScript, a lightweight Node.js + TypeScript REST API, SQLite, and a local TTL cache. All menu items, restaurant names and nutrition figures are synthetic demonstration data.

## Run locally (Windows, macOS, Linux)

Install **Node.js 22.13+** (Node 24 recommended) and npm. Extract the ZIP, open a terminal in the `smart-macro-cart` folder, then run:

```bash
npm ci
npm run setup
npm run dev
```

Wait until both Vite and the API report ready, then open **http://127.0.0.1:5173** in your browser. The API runs on port 3001. If you opened the page before the API was ready, refresh once. No API credentials, cloud database, Redis instance, LLM, or external nutrition service are required. After dependency installation, both runtime and mock ingestion work offline.

For a single-server production-style local demo:

```bash
npm run build
npm start
```

Open **http://127.0.0.1:3001**. Stop the server with Ctrl+C. If a port is busy, close the other local process or change the configured ports together.

## 90-second demo script

1. Open Discover. The sample daily goals and Lunch allocation appear in the tracker. Click **Daily cap** in the Budget dropdown to compare daily versus meal-specific availability.
2. Select **Veg**, optionally expand **Allergen exclusions** and select milk. Observe foods disappear without loosening the restriction. Exact only narrows to exact synthetic fixture rows.
3. Add a dish. Change its portion or sauce in the cart when a modifier is available. The conservative calorie reservation and all remaining macros update.
4. Choose **Lighter swaps** to see alternative portions/cooking modifications for dishes otherwise over the remaining calorie ceiling. To demonstrate clearly, set the Snack budget or add another dish to reduce the remaining allowance.
5. Select **Protein add-on** or click the cart's **Find a protein add-on**; enter an incremental protein floor. The system ranks compact items, checking the lower estimated protein bound. It explains when nobody hits the floor.
6. Go to **Daily log**, click **Fill sample meal**, then **Add to daily log**. The day updates immediately. Add more drafts and click **Save batch** once. Reload to verify persistence. Alternatively, log the demo cart as eaten; no order or payment is placed.
7. Use **Edit goals** for custom kcal/macronutrient goals and 100% meal allocation. Optional adult maintenance estimate changes only the calorie input; it is not a diet prescription.

## Verification

```bash
npm test          # deterministic scoring, ingestion, cache, database tests
npm run test:api  # disposable SQLite DB and live HTTP integration smoke test
npm run build    # TypeScript type check and optimized frontend build
```

The API integration test takes port 39147 temporarily. It never writes to the main demo database.

## Project map

```
smart-macro-cart/
  src/
    shared/models.ts           # Domain models, deterministic budget calculation
    shared/scoring.ts          # Two-stage deterministic filtering/ranking
    offline/provider.ts        # Offline provider port, mock adapter, retry/backoff
    offline/ingest.ts          # Batch ingest entry point
    server/db.ts               # SQLite repository, atomic snapshot, batched logs
    server/cache.ts            # Bounded TTL cache and fallback
    server/validation.ts       # Runtime DTO validation
    server/index.ts            # REST API + static web serving
    client/App.tsx             # Responsive app, state and API calls
    client/components.tsx      # Tracker, feed, cart, filters, goal/log editors
    client/style.css
  data/schema.sql              # SQL schema and indexes
  data/sample-menu.json        # 19 input fixtures; 18 scorable, 1 omitted
  tests/scoring.test.ts        # 12 automated tests
  scripts/smoke-api.mjs        # HTTP integration checks
  TECHNICAL_SPEC.md
  package.json / package-lock.json / tsconfig.json / vite.config.ts
```

### Notes

- The sample goal is a demo value, not a personal recommendation. Optional maintenance-energy calculator is a rough adult estimate. Use demo data, not sensitive medical information.
- Actual restaurant portion sizes, ingredients, allergens, prices, nutrition, and stock require verification. "Exact · demo" is synthetic, not lab-certified.
- This is a single-user, localhost-only prototype. No login, Swiggy integration, real payments or delivery orders. Production security, privacy consent, availability contracts, licensed nutrition source and clinical/allergen review are required before launch.
- Data is persisted in `data/macro-cart.sqlite`. `npm run setup` replaces the menu snapshot, not existing goals or logs. Delete the SQLite file (and any `-wal`/`-shm` files) while servers are stopped to reset your local demo, then rerun setup.
