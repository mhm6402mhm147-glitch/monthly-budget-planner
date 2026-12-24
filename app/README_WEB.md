# Monthly Budget Planner — Web App (all devices)

This branch is the web-based version of Monthly Budget Planner. It is the
same app with every feature — profiles, transactions, budgets, bills,
paychecks, subscriptions, debts, savings goals, net worth, analytics
(daily burn rate, spending by category, month-over-month, unusual
expenses, next-month forecast), tax references
for 41 countries including the Brazil state table, preset sections,
11 languages with Urdu RTL in Jameel Noori Nastaliq, local-only data with
JSON/CSV export and import. Nothing is removed or reduced for smaller
screens; only the arrangement changes with the shape of the device.

## How the layout adapts

The interface responds to viewport width **and** aspect ratio:

| Device shape | Layout |
|---|---|
| Phone portrait | Top bar, bottom navigation, 2 stat cards per row |
| Phone landscape (short, wide) | Slim side rail navigation, 4 stat cards, two-column panels — height goes to content |
| Tablet portrait | Bottom navigation, 2 stat cards, stacked panels |
| Tablet landscape | Bottom navigation, 4 stat cards, two-column panels |
| Laptop / desktop | Left sidebar navigation (content column scrolls), wider content |
| Ultrawide | Sidebar, content up to 1880px, dashboard panels in two columns |

Tables scroll inside their panel on narrow screens instead of squeezing
or pushing the page sideways. Dialogs fit short landscape screens.
Touch targets are at least 44px on touch devices, safe-area insets are
respected on notched phones, and type/spacing scale fluidly with the
screen instead of jumping at fixed sizes.

## Run it

```bash
npm ci
npm run dev        # local development
npm run build      # production build into dist/  (build:web does the same)
npm run preview    # serve the production build locally
```

## Host it (GitHub Pages)

The build uses relative paths (`base: './'`), so `dist/` works from any
sub-path. To publish on GitHub Pages from this branch: build, then serve
the contents of `dist/` (for example with a Pages workflow that uploads
`app/dist`, or by committing `dist/` to a `gh-pages` branch). No server
code, account or sign-in is involved; data stays in the browser's local
storage on each device, and JSON/CSV export is the backup route.

## Install it (home screen / desktop)

The app is a PWA: `public/manifest.webmanifest` plus an offline service
worker. On a phone, open the hosted page and choose **Add to Home
Screen**; on desktop Chrome/Edge, use the install icon in the address
bar. It then opens full-screen in any orientation and works offline.
Note: installed-app data lives in that browser's storage, separate from
other browsers or native builds — export JSON/CSV to move it.

## Verify the responsive layout

```bash
npm run build
node tests/viewport-check.mjs   # 360x740, 740x360, 768x1024, 1024x768,
                                # 1366x768, 1920x1080, 3440x1440
node tests/react-ui.mjs         # full feature/UI regression test
node tests/analytics-check.mjs  # analytics values vs the Python version
```

The viewport check asserts at every size: no horizontal page overflow,
demo totals exact ($3,550 / $2,131 / $1,419), primary navigation usable
and clickable through to Transactions, and the dashboard donut centred.
Screenshots are written to `../screenshots/` relative to `app/`.
