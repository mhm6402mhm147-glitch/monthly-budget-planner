# Monthly Budget Planner — React + TypeScript App

A complete, detailed budget app built in proper specialized languages:
**TypeScript + React 18 + Vite**. This is real source code — not a wrapped
HTML file. The demo month is computed from seed data, never hard-coded.

## Demo data (computed from `src/data/demoData.ts`)

- Income: $3,550 (Paycheck $3,200 + Freelance $350)
- Expenses: $2,131 (Rent $1,050 + Groceries $345.50 + Utilities $162.23
  + Transport $160 + Subscriptions $319.27 + Personal $94)
- Net: $1,419 · Savings rate: 39.97%
- Subscriptions: $319.27/month · Debt remaining: $13,500
- Savings: $2,770 of $9,000 · 52-week challenge: $1,378 · Net worth: $58,370

## Multi-currency (live rates)

All amounts are stored internally in USD. Change the currency in
**Settings** with a single click — the whole app (dashboard, transactions,
budgets, bills, subscriptions, debt, savings, net worth, remaining budget)
re-renders instantly in the new currency. The choice is saved in
localStorage with the rest of the settings (default USD).

Currencies: USD, EUR, GBP, PKR, INR, AED, CAD, AUD, JPY, CNY, SAR, TRY,
BDT, NGN, KES.

Rates are **live**: on load the app fetches them from
https://open.er-api.com/v6/latest/USD (free, no key), falling back to
https://api.frankfurter.app/latest?from=USD if the first source fails.
Rates are cached in localStorage (`monthly-budget-planner-rates-v1`) with
a timestamp and refreshed at most once per hour. Settings shows
"Live rates updated HH:MM" and a Refresh button to force a refresh.

If the device is offline or both sources fail, the app falls back to the
last cached rates, or to the fixed fallback table in
`src/data/currencies.ts` — and Settings clearly shows
"Offline — showing last / fixed rates" so you know the numbers are not
live. Display formatting uses `Intl.NumberFormat` with the correct
symbol and code for the chosen currency.

## Run it

```bash
npm install
npm run dev      # development server at http://localhost:5173
npm run build    # production build into dist/
npm run preview  # preview the production build
```

Requires Node 20+.

## Structure

```
app/
  index.html               Vite entry, loads /src/main.tsx
  vite.config.ts           Vite + React plugin
  tsconfig.json            strict TypeScript
  src/
    main.tsx               React entry, StoreProvider
    App.tsx                shell: top "More sections" dropdown,
                           fixed footer (Dashboard / Transactions /
                           Settings / Remaining Budget only)
    types.ts               Transaction, Bill, Subscription, Debt, Goal, …
    data/demoData.ts       demo seed data (totals computed from it)
    state/store.ts         useReducer + Context, localStorage
                           (key: monthly-budget-planner-v1)
    i18n/translations.ts   11 languages, ~70 keys each; Arabic/Urdu RTL
    utils/format.ts        currency formatting, ids
    utils/calculations.ts  totals, savings rate, net worth, challenge
    components/
      Dashboard.tsx        KPI cards + canvas bar + donut charts
      Transactions.tsx     add/edit/delete, search, type/category filters
      CategoryBudgets.tsx  planned vs spent, progress bars
      BillsTracker.tsx     overdue / upcoming alerts
      PaycheckPlanner.tsx  50 / 20 / 20 / 10 split
      Subscriptions.tsx    monthly + yearly totals
      DebtPayoff.tsx       remaining, progress, editable balances
      SavingsGoals.tsx     goals + 52-week challenge ($1,378)
      NetWorth.tsx         assets − liabilities
      MealGrocery.tsx      meal plan + grocery list
      Settings.tsx         language (one click), bill alert window,
                           reset demo data, clear all
    styles.css             teal #0F4C5C / gold #E9C46A, responsive
```

## How it connects to the wrappers

The parent repo (`../`) holds the multi-platform wrappers:

- **Android / iOS** — Capacitor, `capacitor.config.ts` in the parent repo.
  Point its `webDir` at this app's `dist/` after `npm run build`,
  then `npx cap sync`.
- **Windows / macOS / Linux** — Tauri, `src-tauri/` in the parent repo.
  Set `frontendDist` to this app's `dist/` and run `npm run tauri build`.
- **Web / PWA** — serve `dist/`; the parent `www/` folder holds the
  single-file HTML version of the same app.

Data is stored only in the browser/device localStorage. Nothing is sent
anywhere.
