# Monthly Budget Planner · Python Native

A standalone Python and Flet app for desktop and Android. It includes the dashboard, transactions, category budgets, bills, paycheck planning, subscriptions, debt, savings and the 52-week challenge, net worth, meals and groceries, analytics, and settings.

## Run locally

Use Python 3.10 or newer. Python 3.12 was used for verification. Open a terminal in the directory containing `main.py`.

```sh
python -m venv .venv
```

Activate it with `source .venv/bin/activate` on macOS/Linux or `.venv\Scripts\Activate.ps1` on PowerShell. Then run:

```sh
pip install -r requirements.txt
flet run main.py
```

A desktop session is required for the native window. For local browser testing, use `flet run --web --host 127.0.0.1 main.py`. In web mode, SQLite lives on the host running Python.

## Build native packages

Run these commands from the Python project directory after installing the requirements. Install the matching Flutter platform toolchain on your build host. Use [Flet publishing documentation](https://flet.dev/docs/publish/) and `flutter doctor` to check prerequisites.

| Target | Command | Build host and tooling |
| --- | --- | --- |
| Android APK | `flet build apk` | Linux, Windows, or macOS with the Android SDK and a compatible JDK. |
| Android App Bundle | `flet build aab` | Same Android tooling. Configure release signing for distribution. |
| Windows | `flet build windows` | Windows with Visual Studio’s Desktop development with C++ workload. |
| macOS | `flet build macos` | macOS with Xcode. Configure signing and notarization as needed for distribution. |
| Linux | `flet build linux` | Linux with Flutter’s desktop C++ toolchain and GTK development packages. |

Flet writes build outputs under `build/`. The supplied `pyproject.toml` sets the main module, Python runtime dependencies, Android Internet permission, and macOS outbound-network entitlement.

## Local data and currency

- A SQLite database is created in Flet’s app-data directory when set, or in the user's platform data directory. The path is `budget.sqlite3` within that location. Set `FLET_APP_STORAGE_DATA` to use a different app-data directory.
- The transactions table exposes USD dollars in the generated `amount_usd` column. Its canonical amount is stored as integer USD cents. Each transaction also records the currency, units per USD used at entry, date, category, payment method, type, and description. New entries use the display currency and the quote at form opening. Editing a transaction uses its original entry currency and rate. Unchanged amounts preserve the exact stored USD cents. Transactions also keep the exact amount as entered (`amount_original`) so low-value currencies display exactly: PKR 123.45 entered stays PKR 123.45 instead of coming back as PKR 124.32 after the USD-cent round trip. Totals always use the USD cents.
- If the database file is corrupt, the app moves it aside as a timestamped `budget.sqlite3.corrupt-<stamp>` backup, logs the event to `budget.log` next to the database, and starts fresh with demo data instead of failing to launch. Exceptions from save operations are also written to `budget.log`.
- Settings has an "Export data" panel: transactions for the current month are written as CSV (`transactions-<month>.csv`, next to the database) with columns date, amount_usd, currency, exchange_rate, category, payment_method, type, description and a UTF-8 BOM so Excel opens Arabic/Urdu text correctly.
- The 52-week challenge starts with the first 20 weeks pre-marked ($210 saved), matching the TypeScript version; the target is $1,378.
- Choose from 15 display currencies and 11 interface languages in Settings. Arabic and Urdu use right-to-left layout. Names and descriptions stay as entered. Demo data is seeded once and can be restored with confirmation.
- Rates are fetched from the free [ExchangeRate-API USD endpoint](https://open.er-api.com/v6/latest/USD), with [Frankfurter](https://api.frankfurter.app/latest?from=USD) as a fallback. Settings shows the source and local successful fetch time. A SQLite cache enforces one refresh attempt per hour across restarts. After a failed fetch, or for a currency the fallback provider did not return, the app shows the last saved quote or uses an approximate fixed rate if no quote is saved. Trackers remain usable offline.

## Analytics

Daily burn is recorded expense divided by elapsed calendar days for the current month or by all days for a completed month. Month-over-month compares the selected month with the immediately previous month when it has entries. An unusual expense is at least USD 50 and at least twice the median of two or more other expenses in its category that month, or at least twice the median expense across all categories that month, or at least twice its category budget — so a lone large expense such as Rent is flagged too. The starter forecast averages up to three completed months with transactions and uses the selected month as a preliminary baseline when completed-month history is unavailable.

Paycheck plans, tracked recurring charges, and goal contributions have separate records. Use Transactions to include actual cash movements in the dashboard and analytics.

## Git branch

The ZIP includes `python-native.bundle`, a Git bundle containing the standalone `python-native` branch. Clone it into a fresh folder to run it as an independent project:

```sh
git clone -b python-native /absolute/path/to/python-native.bundle budget-planner-python
```

To add the independent branch to an existing local GitHub checkout, run the following from that checkout:

```sh
git fetch /absolute/path/to/python-native.bundle python-native:python-native
git push -u origin python-native
```

The branch contains the Python app at its root and has its own history. Fetching or pushing it leaves the TypeScript branch and working tree intact.
