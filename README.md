# Monthly Budget Planner — Web App

This branch contains **one app**: the complete web version of Monthly
Budget Planner, in the [`app/`](app/) folder. It adapts its layout to
the aspect ratio of the device being used — phone portrait and
landscape, tablet, laptop, desktop and ultrawide — with no feature
removed on any screen: profiles, transactions, remaining budget,
bills, paychecks, subscriptions, debts, savings goals, net worth,
analytics (daily burn rate, spending by category, month-over-month,
unusual expenses, next-month forecast), tax references for
41 countries including the Brazil 27-state table, preset sections,
11 languages with Urdu RTL, and local-only data with JSON/CSV
export and import.

Demo totals: $3,550 income / $2,131 expenses / $1,419 net.

## Run it

```bash
cd app
npm ci
npm run dev        # local development
npm run build      # production build into app/dist/
npm run preview    # serve the production build locally
```

See [`app/README_WEB.md`](app/README_WEB.md) for the device/layout
matrix, hosting (for example GitHub Pages) and Add-to-Home-Screen
install steps. The built app must be served over http(s) — opening
the source `app/index.html` as a file will not run it.

The native/desktop versions live on the `main` and `python-native`
branches; this branch is web-only.
