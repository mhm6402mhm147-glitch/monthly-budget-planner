# Monthly Budget Planner · Flet profile edition

Use Python 3.11 or 3.12 in an isolated environment.

```sh
python -m venv .venv
# Activate the environment, then install and run:
pip install -r requirements.txt
.venv/bin/flet run main.py
```

On Windows, run `.venv\Scripts\flet.exe run main.py`. Mobile and desktop builds use the corresponding Flet toolchain, for example `flet build apk` for Android. The ZIP contains source and dependencies, with no generated binaries.

## Profiles and presets

All six profile types have their own editable preset ledgers in **More sections**. Country selection adds national tax and accountancy ledgers, while state or province selection creates separate regional filing and evidence ledgers. Changing jurisdiction or type preserves older ledgers with records. Create and switch among profiles in Settings or the profile selector. Settings also includes dedicated currency, language, color scheme and per-section color controls. Setup creates your local profile and opens the separate USD demo. Switch profiles to start using your own data.

Each profile owns a SQLite database. Flet's app-data directory is used when provided by the runtime, or set `BUDGET_STORAGE_DIR` to a directory for a custom location. Integer amounts represent hundredths of the selected profile currency. Normal entry saves numbers unchanged. Migration leaves old USD numbers in an explicitly USD profile. An old converted amount can be wrong, and the app cannot infer the original from the stored number alone. Back up first. In **Settings → Review legacy amounts**, open the affected ledger and use Edit to replace the amount using the original statement. For originally mixed currencies, record corrected entries in separate profiles with the corresponding currency. Changing currency in Settings converts the whole profile after confirmation. The USD demo still opens at income $3,550, expenses $2,131, and net $1,419.

## Local storage and file access

The Flet file picker delegates opening and saving to the OS, including mobile document providers, without requesting blanket storage access. JSON imports add profiles. CSV imports add transactions to the active profile, validate the file before committing, and reject a mismatched currency. The React and Flet editions use different JSON backup schemas. CSV is interchangeable for transactions in the same currency.

## Web references

Before the first online rate refresh, the app asks whether to contact public exchange and tax sources. The choice can be changed in Settings. File import and export also ask for permission before opening the system chooser or save/share interface. Android internet access is a normal manifest permission; the app displays its own confirmation for rate lookups. The file chooser grants access to the chosen file or destination.

Numeric references cover Pakistan's FBR federal standard sales tax, India's CBIC IGST goods schedules, and general statewide sales/use tax for all 50 US states and the District of Columbia. The US table labels state-level or minimum combined figures and states with no general statewide tax. Existing UK VAT, supported EU VAT, Australian GST and selected Canadian references are still available. Pakistan uses the published FBR Act, and India shows the published notification and its effective label. Check amendments and product-specific rates with the source. Provincial Pakistan levies, Indian SGST/CGST, and US local or special rates can differ. Each panel identifies the source and whether the lookup succeeded or a published/cached value is displayed. No rate changes stored amounts.

To let the React browser app use these public adapters when government websites restrict cross-origin requests, start the optional relay:

```sh
BUDGET_TAX_CORS_ORIGIN=http://localhost:5173 python -m src.tax_gateway
```

Set the React variable `VITE_TAX_FEED_URL=http://127.0.0.1:8777/tax`. Keep that relay local for development. For a hosted app, deploy behind HTTPS and configure the exact hosting origin. The relay handles only public jurisdiction queries.

The existing language choices remain, with added Arabic and Urdu labels, RTL alignment and bundled script fonts for Arabic and Devanagari. New labels without translations fall back to English.

Settings include a 154-code currency catalog and Teal & Gold, Dark, Ocean Blue, Forest Green, Rose & Blush, Sunset, and System themes, with per-section custom colors.

## Tests

With the Python environment active, run the reference and local backup tests.

```sh
python -m unittest discover -s tests -v
```

The headless UI tests launch the Flet web client in Chromium with temporary SQLite workspaces. They cover first-install setup, the network permission prompt, exact demo totals and Settings. The existing-profile test also switches profiles and saves a PKR 2,000 subscription.

```sh
npm --prefix tests ci
npm --prefix tests test
npm --prefix tests test -- --existing-profile
```

Use Node 22 or newer. The bundled test Chromium targets Linux. To run with another local Chromium, set `PLANNER_CHROMIUM` to its executable. Set `PYTHON` or `FLET_BIN` if the intended environment's commands are outside your PATH.


## Linked transactions and targets

Adding a bill, subscription, paycheck, debt, savings goal, asset or liability, or preset record creates a transaction for the amount entered. Paychecks and asset entries increase income. Bills, subscriptions, liabilities, debt balances and savings balances are budgeted outflows. Changes to the source record update its linked posting, and deleting a source removes that posting. Explicit debt payments, savings contributions, and recorded payments in later billing months are separate activity. Existing and demo rows are kept as recorded to avoid counting their past transactions twice. The dashboard measures budgeted cash flow. A monthly shortfall shows as Debt owed separately from tracked debt accounts.

Set a target month in Savings Goals or Debt Payoff to divide the outstanding amount by the months remaining, including the month currently shown. The Dashboard and Paycheck Planner show the remaining monthly amounts alongside the net after targets.

Currency conversion uses the latest saved reference for each currency and shows the exact pair and oldest quote time before applying it. Cached quotes work offline. Without a downloaded quote for the pair, conversion stays unavailable. Amounts are rounded to the nearest hundredth, except positive-required target and paycheck values can round to a minimum of one hundredth. JSON preserves transaction links. CSV is a flat transaction export.

Tax references and estimators use the active profile’s country and region. Select the applicable published rate for your taxable amount. Estimates keep the rules shown by the selected reference and do not infer exemptions or local rates beyond that source. The Urdu font is bundled with its original notice.

Published consumption-tax snapshots cover all 41 profile countries and include a verification date and source. Online lookups use a parsed publication or the configured provider when available. A US profile without a saved state lets you select a supply state or district in the estimator. The Brazil estimate uses the official references checked December 2, 2026. It shows the tax included in the invoice price. A $100 domestic purchase in the São Paulo example includes $25.58 in tax at 18% ICMS and non-cumulative PIS/COFINS, with no separately charged IPI. São Paulo is preset when selected or shown as a labelled example when the profile has no state. For other states and municipalities, enter the ICMS or ISS rate for the supply and the IPI from the official product table when separately charged. The dated source list in the app also documents the CBS/IBS transition, which is excluded from the estimate.

Opening an older profile or importing its JSON removes retired planner records and transactions explicitly linked to them. Ordinary grocery transactions and budgets are retained. Older CSV exports have no link metadata, so CSV rows are treated as ordinary transactions.
