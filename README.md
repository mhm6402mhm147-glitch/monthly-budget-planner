# Monthly Budget Planner

A complete, single-file monthly budget planner app. Open `index.html` in any browser — no install, no server, no account needed. It works fully offline and saves your data in your browser (localStorage).

## Demo data

The app ships with a November 2026 demo month so you can see it working straight away:

- **Income:** $3,550
- **Expenses:** $2,131
- **Net:** $1,419
- **Savings rate:** 39.97%
- **Subscriptions:** $319.27/month
- **Debt remaining:** $13,500
- **Savings:** $2,770 of $9,000
- **52-week challenge:** $1,378
- **Net worth:** $58,370

You can edit, add or delete transactions — the totals, charts and remaining budget update instantly. Use **Settings → Reset demo data** to restore the demo month.

## Features

- **Dashboard** — income, expenses, net, savings rate and net worth at a glance, with a cash-flow bar chart and a spending-by-category donut chart (drawn with plain canvas — no external chart library)
- **Transactions** — add, edit (via delete + re-add), delete, instant search, and type / category filters
- **Category Budgets** — spending vs. limit for Housing, Food, Utilities, Transport, Dining, Entertainment and Shopping
- **Bills Tracker** — upcoming and overdue bill alerts
- **Paycheck Planner** — $3,550 split 50 / 20 / 20 / 10
- **Subscriptions** — $319.27/month, $3,831.24/year
- **Debt Payoff** — $13,500 remaining, with progress per debt
- **Savings Goals + 52-week challenge** — $2,770 of $9,000 saved; challenge target $1,378
- **Net Worth** — $58,370 (assets $71,870 − debts $13,500)
- **Meal & Grocery** — weekly meal plan, $101.10 estimated total

## Navigation — like a highly advanced app

- A **"More sections" dropdown menu** at the top holds Category Budgets, Bills Tracker, Paycheck Planner, Subscriptions, Debt Payoff, Savings Goals, Net Worth and Meal & Grocery.
- A **fixed bottom footer** shows only four items, each with an icon and label: **Dashboard, Transactions, Settings, and Remaining Budget**. Remaining Budget shows the remaining amount ($1,419 in the demo month).

## Multilingual

Change the language in **Settings** with a single click — the whole interface (menus, buttons, labels and headings) changes instantly. Supported languages:

English, French, Spanish, Dutch, German, Italian, Portuguese, Arabic, Chinese, Hindi, Urdu.

Arabic and Urdu switch the layout to right-to-left (RTL). Names you type yourself (transaction descriptions, etc.) stay exactly as you entered them — they are not translated.

## Design

Teal (`#0F4C5C`) and gold (`#E9C46A`) design, clean spacing, modern premium sans-serif font (Inter with a system-ui fallback, so it still looks right offline), responsive and mobile-friendly.

## How to use

1. Download or clone this repository.
2. Open `index.html` in any modern browser (double-click it, or drag it into a browser window).
3. That's it — no build step, no internet connection required.

## Settings

- **Language** — one-click switch for the whole app (see above).
- **Bill alert window** — choose 7, 14 or 30 days ahead for upcoming-bill alerts.
- **Reset demo data** — restores the original demo month (with a confirmation prompt).
- **Clear all data** — removes all transactions (with a confirmation prompt).

## Tech

- One self-contained `index.html` — inline CSS + JavaScript, no external dependencies, no external scripts.
- Data is stored only in your browser's localStorage. Nothing is sent anywhere.
- Charts are drawn with the HTML canvas element — no chart library is loaded.

## Licence

MIT — free to use, share and adapt.
