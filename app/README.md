# Monthly Budget Planner · profile edition

```sh
npm ci
npm run dev
npm run build
```

Use Settings to add and switch between Personal, Business, Freelancer, Student, Household/Family, and Taxes & Accountancy profiles. Setup creates your local profile from your name, profile type, country, region, currency, language and color scheme, then opens the separate USD demo. The **More sections** menu lists editable ledgers generated for the profile and jurisdiction. Earlier preset records remain accessible after a profile type or jurisdiction change.

## Data and currency

Each profile stores amounts as integer hundredths of that profile's own currency. New entries are recorded exactly as entered. Changing the profile currency in Settings converts stored amounts after showing the downloaded rate and asking for confirmation. Use a new profile for a different set of funds. Legacy version-1 values were already stored as USD, so migration preserves the stored numbers in an explicitly labeled USD profile. Historical entry amounts that the old app converted and did not retain cannot be reconstructed from the old React store. Back up first. Use **Settings → Review legacy amounts** to open the affected ledger, then edit the row using the original statement. For originally mixed currencies, record corrected entries in separate profiles with the corresponding currency. Currency conversion applies to the entire selected profile.

The standalone demo is USD and starts at income $3,550, expenses $2,131, and net $1,419. Opening a fresh demo creates another independent profile.

## Files and mobile integration

Planner data is stored in the browser on this device. Settings exports all local profiles as JSON and the current profile's transactions as CSV. JSON import adds copies rather than replacing local profiles. CSV validates the complete file before adding rows, accepts a planner CSV export from either edition, and rejects a different currency. The browser requests file access through its picker and saves using a system save picker, sharing, or download depending on platform support.

For a Capacitor 7 wrapper, retain your project's platform files and config, use the locked Filesystem and Share plugins, and run `npx cap sync` after rebuilding the wrapper's web output. The native export writes an app-cache file and opens the system share sheet, from which a file-saving app can be selected. Imports use the system file chooser exposed by the WebView. These flows avoid blanket storage access.

## Rates

Before the first online rate refresh, the app asks whether to contact public exchange and tax sources. The choice can be changed in Settings. File import and export also ask for permission before opening the system chooser or save/share interface. Android internet access is a normal manifest permission; the app displays its own confirmation for rate lookups. The file chooser grants access to the chosen file or destination.

Numeric references cover Pakistan's FBR federal standard sales tax, India's CBIC IGST goods schedules, and general statewide sales/use tax for all 50 US states and the District of Columbia. The US table labels state-level or minimum combined figures and states with no general statewide tax. Existing UK VAT, supported EU VAT, Australian GST and selected Canadian references are still available. Pakistan uses the published FBR Act, and India shows the published notification and its effective label. Check amendments and product-specific rates with the source. Provincial Pakistan levies, Indian SGST/CGST, and US local or special rates can differ. Each panel identifies the source and whether the lookup succeeded or a published/cached value is displayed. No rate changes stored amounts.

Some authorities disallow browser cross-origin requests. Run the optional relay in the Flet source or provide a compatible trusted endpoint as `VITE_TAX_FEED_URL`. The app passes `country` and `region` query parameters. A successful JSON response contains `source` (HTTPS URL), `rates` (array of objects with `label` and numeric percentage `rate`), and optional `effective` date. Return a failure status when no current rate can be verified. Serve the relay over HTTPS for a hosted HTTPS app and allow the app's origin. The endpoint receives jurisdiction identifiers only.

The existing 11-language catalog remains, with additional Arabic and Urdu UI labels and responsive RTL layout. Other languages use English for new labels that have no translation.

Settings include a 154-code currency catalog and Teal & Gold, Dark, Ocean Blue, Forest Green, Rose & Blush, Sunset, and System themes, with per-section custom colors.

## Tests

With Node 22 or newer, build the app and run the headless browser test for first-install setup, demo totals, local persistence and JSON/CSV download and import.

```sh
npm run build
npm --prefix tests ci
npm --prefix tests test
```

The bundled test Chromium targets Linux. On other platforms, set `PLANNER_CHROMIUM` to your local Chromium executable.

## iPhone build

The iOS target uses the same web build and bundle identifier as Android, with the
Capacitor Swift Package Manager project under `ios/App/`. Its deployment target
is iOS 16.4. The icon and launch screen use the same Capacitor artwork as the
existing Android resources. Records are kept in the app's local storage on each
device. To move Android data to iPhone, export a full JSON backup on Android and
import it in the iPhone app. On iPhone, use **Save to Files** in the export share
sheet, and choose a local destination for a device-only backup.

For local simulator development from the `app/` directory on macOS:

```sh
npm ci
npm run build
mkdir -p www
rsync -a --delete dist/ www/
npx cap sync ios
npx cap open ios
```

Select the **App** scheme and an iPhone simulator in Xcode. After merging the
repository-root `.github/workflows/ios.yml` and the `app/` directory into
`main`, the **iOS unsigned IPA** workflow also runs on pushes affecting the
app. To run it manually, choose it under **Actions**, select `main`, and click
**Run workflow**. Download the `MonthlyBudgetPlanner-iOS-unsigned` artifact and
extract `MonthlyBudgetPlanner-iOS-unsigned.ipa`.

The artifact is an **unsigned IPA** for sideloading. The workflow uses Xcode to
archive the physical-device build and packages the archived app as
`Payload/App.app`. A sideloading tool such as [AltStore Classic](https://faq.altstore.io/altstore-classic/your-altstore)
must sign it as part of installation. The artifact cannot be installed directly
from Files or distributed through the App Store. No Apple signing credentials
are used by the workflow.

Run the shared browser regression suite against an iPhone-sized WebKit viewport
after building the web app:

```sh
npm --prefix tests ci
npx --prefix tests playwright-core install webkit
PLANNER_WEBKIT=1 PLANNER_IPHONE_VIEWPORT=1 npm --prefix tests test
```

The browser suite exercises the shared UI. Use the Xcode simulator or a physical
iPhone to verify native file-picker and share-sheet behavior.


## Linked transactions and targets

Adding a bill, subscription, paycheck, debt, savings goal, asset or liability, or preset record creates a transaction for the amount entered. Paychecks and asset entries increase income. Bills, subscriptions, liabilities, debt balances and savings balances are budgeted outflows. Changes to the source record update its linked posting, and deleting a source removes that posting. Explicit debt payments, savings contributions, and recorded payments in later billing months are separate activity. Existing and demo rows are kept as recorded to avoid counting their past transactions twice. The dashboard measures budgeted cash flow. A monthly shortfall shows as Debt owed separately from tracked debt accounts.

Set a target month in Savings Goals or Debt Payoff to divide the outstanding amount by the months remaining, including the month currently shown. The Dashboard and Paycheck Planner show the remaining monthly amounts alongside the net after targets.

Currency conversion uses the latest saved reference for each currency and shows the exact pair and oldest quote time before applying it. Cached quotes work offline. Without a downloaded quote for the pair, conversion stays unavailable. Amounts are rounded to the nearest hundredth, except positive-required target and paycheck values can round to a minimum of one hundredth. JSON preserves transaction links. CSV is a flat transaction export.

Tax references and estimators use the active profile’s country and region. Select the applicable published rate for your taxable amount. Estimates keep the rules shown by the selected reference and do not infer exemptions or local rates beyond that source. The Urdu font is bundled with its original notice.

Published consumption-tax snapshots cover all 41 profile countries and include a verification date and source. Online lookups use a parsed publication or the configured provider when available. A US profile without a saved state lets you select a supply state or district in the estimator. The Brazil estimate uses the official references checked December 2, 2026. It shows the tax included in the invoice price. A $100 domestic purchase in the São Paulo example includes $25.58 in tax at 18% ICMS and non-cumulative PIS/COFINS, with no separately charged IPI. São Paulo is preset when selected or shown as a labelled example when the profile has no state. For other states and municipalities, enter the ICMS or ISS rate for the supply and the IPI from the official product table when separately charged. The dated source list in the app also documents the CBS/IBS transition, which is excluded from the estimate.

Opening an older profile or importing its JSON removes retired planner records and transactions explicitly linked to them. Ordinary grocery transactions and budgets are retained. Older CSV exports have no link metadata, so CSV rows are treated as ordinary transactions.
