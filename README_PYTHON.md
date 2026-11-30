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

Each profile owns a SQLite database. Flet's app-data directory is used when provided by the runtime, or set `BUDGET_STORAGE_DIR` to a directory for a custom location. Integer amounts represent hundredths of the selected profile currency, without conversion. Migration leaves old USD numbers in an explicitly USD profile. An old converted amount can be wrong, and the app cannot infer the original from the stored number alone. Back up first. In **Settings → Review legacy amounts**, open the affected ledger and use Edit to replace the amount using the original statement. For originally mixed currencies, record corrected entries in separate profiles with the corresponding currency. Changing the currency label affects all rows in that profile. The USD demo still opens at income $3,550, expenses $2,131, and net $1,419.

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
