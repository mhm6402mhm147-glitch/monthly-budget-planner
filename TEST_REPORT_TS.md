# Test Report — TypeScript/React Monthly Budget Planner (main branch)

**App:** `~/workspace/monthly-budget-planner/app/` (React 18 + Vite 5 + TypeScript)
**Date tested:** 2026-11-27
**Method:** `npm run build` + a runnable harness (`app/tests/failure-tests.ts`, bundled with esbuild and executed in Node) that imports the real source modules (`calculations`, `exportCsv`, `currencies`, `demoData`, `translations`) and exercises them with hostile inputs. `pickRates`/`fetchLiveRates` (`src/state/rates.tsx`) and `loadInitial` (`src/state/store.tsx`) are not exported, so they were extracted **verbatim** from source, type-stripped with esbuild, and run with mocked `fetch`/`localStorage`. No source files were modified; nothing was pushed to GitHub.
**Not tested here:** visual/mobile rendering in a real browser (no browser/display on this machine), Capacitor/Tauri native builds, the Python/Flet branch (separate task).

## Verdict

The app builds cleanly, all demo totals are exact, and the happy path is solid. But there is **no safety net for bad saved data**: a single corrupt value in `localStorage` can white-screen the whole app (no error boundary), and the CSV export crashes on malformed transactions. The rates fallback chain is genuinely good; the weak spots are input validation and state validation.

## Results by area (95 assertions: 89 pass, 6 confirmed crashes)

| Area | Pass | Confirmed crash | Notes |
|---|---|---|---|
| Build (`tsc -b && vite build`) | 1 | 0 | 53 modules, 1.64 s, no warnings. dist 688 KB, JS 220.70 KB (gzip 70.50 KB) |
| Demo totals (recomputed from `demoData`) | 11 | 0 | Income $3,550 / expenses $2,131 / net $1,419 / 39.97%; subs $319.27; debt $13,500; savings $2,770/$9,000; net worth $58,370; 52-week $1,378 (saved $210) |
| Analytics edge cases | 15 | 0 | Empty month, zero income, only income all safe (no div-by-zero) |
| CSV export | 7 | 3 | Escaping works; crashes on malformed rows (F4) |
| Currency / Intl | 8 | 3 | 15 currencies OK; invalid codes throw (F2) |
| i18n | 14 | 0 | 105 keys × 11 languages, all complete; unknown language falls back to English |
| Month validation | 7 | 0 | Regex accepts invalid months (F8) |
| Live rates (mocked fetch) | 14 | 0 | All fallback scenarios pass; no timeout (F5) |
| Store `loadInitial` (mocked storage) | 13 | 0 | Corrupt JSON handled; bad values kept verbatim (F2, F3, F8, F9) |

## Findings (crashes and wrong results)

### HIGH

**F1 — No error boundary anywhere → any render error white-screens the app.**
Location: `src/main.tsx`, `src/App.tsx` (grep: no `ErrorBoundary` / `componentDidCatch` / `getDerivedStateFromError` in `src/`).
Input: any of F2/F3 below. Severity: **High**.
Fix: add an `ErrorBoundary` component, wrap `<App />` in `main.tsx`, with a "Reset saved data and reload" button that clears `monthly-budget-planner-v1` and reloads.

**F2 — Corrupt `settings.currency` in localStorage crashes every screen.**
Location: `src/state/store.tsx:118-121` (`loadInitial` copies `parsed.settings.currency` verbatim, no validation); `src/data/currencies.ts:66-72` (`formatCurrency` → `new Intl.NumberFormat(..., { currency: code })`).
Repro (verified in Node): saved currency `"US"` → `RangeError: Invalid currency code : US`; `""` → same; `undefined` → `TypeError: Currency code is required with currency style`. Every component calls `formatMoney`, so the first render throws. Note: bogus **3-letter** codes do *not* throw — `"ABC"` renders as `ABC 100.00`, `"XXX"` as `¤100.00` (wrong display, no crash).
Severity: **High** (needs corrupt/edited storage, but storage is user-editable and shared with older app versions).
Fix: in `loadInitial`, accept the currency only if it is in the `CURRENCIES` list, else `'USD'`; also guard `formatCurrency` to fall back to USD for any code not in the list.

**F3 — Corrupt non-transaction arrays in localStorage crash the app.**
Location: `src/state/store.tsx:107-127` — `loadInitial` validates only `parsed.transactions`; `bills`, `subscriptions`, `debts`, `goals`, `assets`, `meals`, `groceries`, `challengeWeeks`, `budgets` are passed through unchecked.
Repro (verified): saved `bills: null` → `Dashboard.tsx` does `state.bills.filter(...)` → `TypeError: Cannot read properties of null`. Same class of crash for any of the other lists (`state.subscriptions.map`, `state.debts.map`, …).
Severity: **High**.
Fix: in `loadInitial`, default every list with `Array.isArray(parsed.bills) ? parsed.bills : demo.bills` (same for all lists), and validate `settings` fields (language in the 11-language list, `billAlertDays` a finite number).

**F4 — CSV export crashes on malformed transactions.**
Location: `src/utils/exportCsv.ts:32` (`tx.amount.toFixed(2)`) and `:31` (`tx.date.padStart(2, '0')`).
Repro (verified): a transaction with missing/`null` `date` → `TypeError: Cannot read properties of undefined (reading 'padStart')`; a transaction with a string `amount` (`"100"`) → `TypeError: tx.amount.toFixed is not a function`. The throw happens inside the click handler, so the Export button silently does nothing (no download, console error only).
Severity: **Medium-High**.
Fix: sanitize each row — `String(tx.date ?? '01').padStart(2, '0')`, `Number(tx.amount)` with `Number.isFinite` fallback to `0`, `tx.name ?? ''`.

**F5 — Live-rates fetch has no timeout; a hung request disables Refresh for the session.**
Location: `src/state/rates.tsx:52-64` (`fetchLiveRates` — plain `fetch`, no `AbortController`/timeout).
Repro (verified): a `fetch` that never resolves was still pending after a 2 s race. While it hangs, `loading` stays `true` and `fetching.current` stays `true`, so every later `refresh()` returns early — the Refresh button is dead until the page is reloaded.
Severity: **Medium**.
Fix: wrap each fetch in `AbortController` with an 8–10 s timeout; reset `fetching.current` in a `finally` (already done) and treat a timeout like any other fetch failure (fall back to cache/fixed).

### MEDIUM

**F6 — `averageDailySpend` counts an invalid day "32" as elapsed day 32.**
Location: `src/utils/calculations.ts:111-116` — `parseInt(t.date, 10)` with no range check, `elapsedDays = Math.max(...)`.
Repro (verified): expenses on dates `abc, 32, 00, "", 3, 03, 15xyz` totalling $280 → `elapsedDays = 32`, avg `$8.75` (correct would be 15 days, `$18.67`). `expensesByDay` silently drops day 32, so the two helpers disagree.
Fix: filter days to `1..daysInMonth` in both functions.

**F7 — Transaction date is a free-text field with no validation.**
Location: `src/components/Transactions.tsx` — date `<input>` has no `type`/`min`/`max`, and `submit()` never validates it.
Repro: typing `abc`, `99`, or `` saves fine. CSV then contains `2026-11-abc` / `2026-11-00`; Analytics silently drops the row.
Severity: **Medium**.
Fix: `type="number" min={1} max={31}` (or a day select) and reject/ clamp invalid values in `submit()` with `formError`.

**F8 — Month validation accepts impossible months; `loadInitial` doesn't validate month at all.**
Location: `src/state/store.tsx:88-89` — `SET_MONTH` regex `/^\d{4}-\d{2}$/` accepts `2026-13` and `2026-00`; `loadInitial` keeps `parsed.month` verbatim (verified: `"garbage"` kept).
Repro: month `2026-13` matches no transaction → all totals $0, month picker shows blank, CSV dates become `garbage-01`.
Severity: **Medium**.
Fix: validate month `01`–`12` in the reducer and in `loadInitial` (fallback `'2026-11'`).

**F9 — NaN / Infinity amounts from corrupt storage propagate to the UI.**
Location: `src/state/store.tsx` (`loadInitial` never checks `amount`); `src/utils/calculations.ts:12-14` (`toUsdCents(NaN)` = `NaN`).
Repro (verified): transaction with missing `amount` → `totalIncome`/`totalExpenses` = `NaN` → UI shows `$NaN`; `Infinity` amount → `$∞`.
Severity: **Medium**.
Fix: in `loadInitial`, drop or coerce transactions whose `amount` is not a finite number.

**F10 — Bill `dueDay` is not validated on submit.**
Location: `src/components/BillsTracker.tsx:29` — `dueDay: Number(form.dueDay)` with no range check (input `min`/`max` are not enforced on submit).
Repro: due day `0`, `99` saves; bill shows `Due 99` and is labelled "Upcoming" forever; `0` is permanently "Overdue".
Severity: **Medium**.
Fix: validate `1 <= dueDay <= 31` in `submit()` and show an error otherwise.

**F11 — Analytics "inflation note" hardcodes its conclusion.**
Location: `src/components/Analytics.tsx:155` — text always says "spending grew faster than income this month", even when income grew faster.
Repro: any month where income MoM % > expenses MoM % (demo happens to be true: +7.4% vs +4.4%, so it reads correctly today).
Severity: **Medium** (wrong text, not a crash).
Fix: compute the comparison (`momChange > momIncomeChange`) and render the matching sentence.

**F12 — Subscriptions page uses the wrong label.**
Location: `src/components/Subscriptions.tsx` — the "you'd save by cancelling" line uses `t(lang, 'cancelSaving')` ("Cancel and save") as its label, rendering `Cancel and save: $319.27 per month — Cancel and save.`
Severity: **Medium** (visible UI text bug).
Fix: add a dedicated i18n key (e.g. `cancelAllSaving`: "Cancelling all subscriptions would save") in all 11 languages.

**F13 — CSV has no UTF-8 BOM; non-Latin text garbles in Excel.**
Location: `src/utils/exportCsv.ts:36-37` (`downloadCsv` creates the Blob without a BOM).
Repro: descriptions with Arabic/Urdu/emoji (verified present in CSV output) open as mojibake in Excel on Windows (Excel assumes Windows-1252 without a BOM).
Severity: **Medium**.
Fix: prepend `'\uFEFF'` to the CSV string in `downloadCsv`.

**F14 — CSV renders a missing description as the literal word "undefined".**
Location: `src/utils/exportCsv.ts:39` (`tx.name` passed straight to `csvCell` → `String(undefined)`).
Repro (verified): row ends `...,Expense,undefined`.
Severity: **Low-Medium**.
Fix: `tx.name ?? ''` (covered by the F4 sanitising fix).

**F15 — Remaining-Budget page uses float sums, not integer cents.**
Location: `src/App.tsx` — income/expenses computed with `.reduce((s, tx) => s + tx.amount, 0)` instead of `totalIncome`/`totalExpenses` from `calculations.ts`.
Severity: **Low** (Intl rounds the display to 2 decimals, so it is invisible today; latent float-error source).
Fix: use the `calculations.ts` helpers.

**F16 — "Clear All Data" doesn't clear all data.**
Location: `src/state/store.tsx` `CLEAR_ALL` — returns demo data with empty `transactions`/`bills`/`subscriptions`, but keeps `budgets`, `debts`, `goals`, `assets`, `meals`, `groceries`, `challengeWeeks`.
Severity: **Low-Medium** (misleading label; a user clearing data to start fresh keeps debts/goals).
Fix: empty all lists, or rename the button to "Clear transactions, bills & subscriptions".

### LOW

**F17 — Far-future bills are labelled "Upcoming" even outside the alert window.**
Location: `src/components/BillsTracker.tsx:14-19` — `status()` returns `'upcoming'` for both "due within alert window" and "due much later".
Fix: add a neutral status for bills beyond the alert window.

**F18 — Editor round-trip can drift by up to $0.01 in non-USD currencies.**
Verified by brute force over amounts $0.01–$500 × 6 rates: worst drift `$0.0100` (e.g. $257.96 @ EUR 0.9121 → shown 235.29 → saved back as $257.97). Within a cent; acceptable, recorded for completeness.

**F19 — Sub-cent amounts round to a $0.00 transaction.**
`toUsdCents(0.001) = 0`: entering `$0.001` passes the `> 0` check, then saves as `$0.00`. Fix: reject amounts that round to 0, or require `>= 0.01`.

**F20 — No maximum amount; huge amounts lose precision.**
`toUsdCents(1e21) = 1e23`, not a safe integer. Entering `1e21` is accepted (`Number.isFinite` passes). Fix: cap the amount (e.g. `< 1,000,000,000`) with a validation message.

**F21 — Analytics hardcodes a 30-day month.**
`expensesByDay(tx, 30)` / `projectedMonthEnd(tx)` default to 30 days: February (28 days) is over-projected, 31-day months under-projected. Fix: compute days in `state.month` (`new Date(y, m, 0).getDate()`).

**F22 — Grocery quantity can be negative.**
`src/components/MealGrocery.tsx` — `qty: Number(form.qty) || 1`: `-2` is truthy, so qty `-2` saves and the line total goes negative. Fix: `Math.max(1, ...)`.

**F23 — Charts render oddly with negative/blank data.**
Negative amounts (only reachable via corrupt storage) draw inverted bars; expenses with an empty category render a blank label in the Dashboard donut list. Cosmetic; fixed by F9 + falling back to "—" for empty categories.

**F24 — No way to back up / restore data.**
Only CSV export of transactions exists; there is no JSON export/import. If `localStorage` is cleared (browser cleanup, new device), all data is gone. See "Add" list below.

**F25 — No delete confirmation for transactions/bills/subscriptions.**
Delete is one click with no undo; only Reset/Clear ask for confirmation. See "Add" list below.

## What passed (worth keeping)

- **Totals are exact** — integer-cents math, verified against the demo data; the `0.1 + 0.2` float trap is handled.
- **Rates fallback chain is robust** — er-api down / 500 / malformed JSON / empty rates all fall through to Frankfurter; both down throws and the caller falls back to cache, then fixed rates. Cache is validated for shape, stale cache triggers a refetch, and tampered cache values (negative/string) are ignored by `rateFor`.
- **CSV escaping is correct** — commas, double quotes (`""`), embedded newlines, `\r`, emoji and Arabic text all survive (verified in output).
- **Analytics empty-state guards** — empty month, zero income, only income, no expenses: no division by zero anywhere (`savingsRate`, `averageDailySpend`, `projectedMonthEnd`, donut `|| 1`, bar `Math.max(..., 1)`).
- **i18n complete** — 105 keys in all 11 languages, no missing keys; unknown language falls back to English, unknown key returns the key.
- **Percentage guards** — budgets, debt and savings goals all guard `target > 0` before dividing.
- **Editor rate lock** — the opening exchange rate is captured when the form opens, so a background live-rate refresh can't change the conversion mid-edit.
- **Old-schema migration** — transactions saved before the currency fields existed are migrated with `currency: 'USD'`, `exchange_rate: 1`, `payment_method: 'Cash'`.

## Inventory / counts

- **Files:** 31 under `src/` (25 code files + 5 font files + 1 font licence); 13 screens/pages: dashboard, transactions, budgets, bills, paycheck, subscriptions, debt, savings, networth, meal, analytics, settings, remaining.
- **Lines:** 2,612 total (2,356 TS/TSX + 256 CSS). Largest files: `translations.ts` (1,050+ lines), `Transactions.tsx`, `Analytics.tsx`, `demoData.ts`.
- **Languages:** 11 (en, fr, es, nl, de, it, pt, ar, zh, hi, ur), 105 keys each; RTL for ar/ur.
- **Currencies:** 15 (USD, EUR, GBP, PKR, INR, AED, CAD, AUD, JPY, CNY, SAR, TRY, BDT, NGN, KES); live rates via open.er-api.com → Frankfurter fallback, 1-hour cache.
- **Dependencies (installed):** react 18.3.1, react-dom 18.3.1, vite 5.4.21, typescript 5.9.3, @vitejs/plugin-react 4.7.0, @types/react 18.3.32, @types/react-dom 18.3.7. `npm outdated` shows every package one major behind latest (React 19.3.1, Vite 8.4.0, TypeScript 7.0.2, plugin-react 6.3.0) — all current within their majors. **npm audit could not run** here: the registry audit endpoint returns `403 Forbidden — policy_denied`, so vulnerabilities were **not** checked.
- **Tests:** none existed before this run. New: `app/tests/failure-tests.ts` (89 passing assertions + 6 confirmed crash scenarios). Run with: `./node_modules/.bin/esbuild tests/failure-tests.ts --bundle --format=esm --platform=node --outfile=/tmp/failure-tests.mjs && node /tmp/failure-tests.mjs`

## Prioritised list — what can be updated or added

### Fix first (crash / data-loss risk)
1. **Validate saved state in `loadInitial`** (F2, F3, F8, F9) — whitelist currency, language, month `01`–`12`, every list `Array.isArray`, finite amounts. This single fix closes the four highest-severity findings.
2. **Add an error boundary** (F1) — so one bad render never white-screens the app again.
3. **Sanitise CSV rows** (F4, F14) + **add the UTF-8 BOM** (F13).
4. **Add a fetch timeout** to the rates loader (F5) — `AbortController`, 8–10 s per source.

### Fix next (wrong results / wrong text)
5. Validate transaction date (F7) and bill due day (F10); validate month `01`–`12` (F8).
6. Fix the Analytics inflation note to be computed, not hardcoded (F11).
7. Fix the Subscriptions "Cancel and save" label (F12).
8. Use real days-in-month in Analytics (F21) and validate the day range in `averageDailySpend`/`expensesByDay` (F6).
9. Use integer-cents helpers on the Remaining page (F15); cap amounts and reject sub-cent/negative quantities (F19, F20, F22).

### Add (features)
10. **JSON backup / restore** — export full app state, import it back (closes F24; the biggest data-safety gap after validation).
11. **Delete confirmation / undo** — confirm before deleting a transaction/bill/subscription, or a short "Undo" toast (F25).
12. **Copy previous month / carry-over** — month switching currently starts empty; let the user copy last month's budgets or transactions into a new month (F28 in spirit).
13. **Tests in CI** — keep `tests/failure-tests.ts` and run it on every change; add a React render smoke test (jsdom + React Testing Library) so render crashes like F2/F3 are caught automatically.
14. **Edit/delete for budgets, debts, goals, meals** — several lists are add-only or edit-via-number-input only; make them fully editable like transactions.
15. **Recurring transactions** — auto-add monthly bills/subscriptions as transactions (they currently exist in two separate places).
16. **Dependency upgrades (planned, not urgent)** — React 18 → 19, Vite 5 → 6/8, TypeScript 5.9 → 7; do these on a branch with a full test pass, since React 19 and Vite 8 are major jumps. Run `npm audit` on a machine where the registry allows it — it was blocked here.
17. **Visual/mobile check** — responsive layout, canvas charts and RTL (Arabic/Urdu) have never been visually tested in a browser; check on a phone-sized viewport before calling the app finished.

---

# Round 2 — fixes applied + brutal re-testing (2026-11-27)

**Scope:** fix every round-1 finding (F1–F23), then test more brutally
(41,200 fuzz calls, 10k-transaction stress, every localStorage corruption
shape, rates timeout, 1,000 rapid reducer switches), find new flaws, fix
those too. Python/Flet branch untouched; nothing pushed to GitHub.

## Fixes applied (round 1 findings)

| Finding | Fix | Where |
|---|---|---|
| F1 no error boundary | New `ErrorBoundary` class component (fallback + "Try again" + "Reset saved data and reload" which clears both storage keys) wrapped around the whole app | `src/components/ErrorBoundary.tsx`, `src/main.tsx` |
| F2 corrupt currency | `loadInitial` whitelists currency against the 15-code list (else USD); `formatCurrency` falls back to USD for any unsupported code; `SET_CURRENCY` reducer rejects invalid codes | `src/state/store.tsx`, `src/data/currencies.ts` (`isSupportedCurrency`) |
| F3 corrupt lists | Every list validated in `loadInitial`: non-array → demo default, non-object items filtered, numeric fields coerced via `safeMoney`/`safeInt`; settings language whitelisted (11 langs), `billAlertDays` clamped 1–30 | `src/state/store.tsx` |
| F4/F14 CSV crashes | Rows sanitised (missing date → `01`, string/NaN amount → `0.00`, missing name → `''`, bad month → state month, bad type → `Expense`); non-object rows skipped | `src/utils/exportCsv.ts` |
| F13 CSV BOM | `downloadCsv` prepends UTF-8 BOM (`\uFEFF`) so Arabic/Urdu open correctly in Excel | `src/utils/exportCsv.ts` |
| F5 rates timeout | `fetchWithTimeout` — `AbortController`, 8 s per source (verified: hung er-api + hung Frankfurter aborts in 16,014 ms, then falls back) | `src/state/rates.tsx` |
| F6/F7 date validation | `expensesByDay`/`averageDailySpend` only count real days (1–31, valid for the month); Transactions form uses `type="number" min/max` + `isValidDay` check in `submit()` | `src/utils/calculations.ts`, `src/components/Transactions.tsx` |
| F8 month validation | Strict `YYYY-MM` with month 01–12 in `SET_MONTH` and `loadInitial` (`isValidMonth`); Feb 29 validated against leap years | `src/utils/validation.ts`, `src/state/store.tsx` |
| F9 NaN/Infinity | `toUsdCents` returns 0 for non-finite/out-of-range; all total helpers use `safeMoney`; corrupt transactions dropped on load | `src/utils/calculations.ts`, `src/state/store.tsx` |
| F10 bill due day | `submit()` rejects non-integer / out-of-range dueDay; `loadInitial` clamps 1–31 | `src/components/BillsTracker.tsx`, `src/state/store.tsx` |
| F11 inflation note | Conclusion computed (`momChange > momIncomeChange`) instead of hardcoded | `src/components/Analytics.tsx` |
| F12 Subscriptions label | New `cancelAllSaving` key in all 11 languages ("Cancelling all subscriptions would save"); line now reads `Cancelling all subscriptions would save: $319.27 per month.` | `src/i18n/translations.ts`, `src/components/Subscriptions.tsx` |
| F15 float sums | Remaining page uses `totalIncome`/`totalExpenses` (integer cents) instead of float `.reduce` | `src/App.tsx` |
| F16 Clear All | `CLEAR_ALL` now empties budgets, debts, goals, assets, meals, groceries and challenge weeks too (settings kept) | `src/state/store.tsx` |
| F17 far-future bills | `status()` returns `'later'` for bills beyond the alert window (distinct badge class) | `src/components/BillsTracker.tsx` |
| F19/F20 sub-cent / huge amounts | `sanitizeAmount` rejects amounts that round to $0.00 and amounts > $1,000,000,000; Transactions form rejects both | `src/utils/validation.ts`, `src/components/Transactions.tsx` |
| F21 30-day month | Analytics uses real `daysInMonth(state.month)` (28/29/30/31) for projection and daily chart | `src/components/Analytics.tsx` |
| F22 grocery qty | `submit()` requires integer qty ≥ 1; `loadInitial` clamps qty ≥ 1 | `src/components/MealGrocery.tsx`, `src/state/store.tsx` |
| F23 negative/blank charts | Closed by F9 + empty-category fallback (`'—'`) already in Analytics | — |

New shared module: `src/utils/validation.ts` — `isValidMonth`, `daysInMonth`,
`isValidDay`, `sanitizeDay`, `sanitizeAmount` (cap $1bn, sub-cent rejection),
`safeMoney`, `safeNumber`, `safeString`, `safeInt`.

## Round-2 brutal testing

New harness: `app/tests/brutal-tests.ts` (run: esbuild bundle → node).
`tests/failure-tests.ts` updated to assert fixed behaviour instead of crashes.

| Area | Result |
|---|---|
| Fuzz | **41,200 calls, 0 unexpected throws** — hostile amounts (NaN, ±Infinity, −0, 1e308, 1e21, strings, null, objects), dates (`2026-02-30`, `0000-00`, `9999-99`, Arabic-Indic digits), months, 10k-char/emoji/RTL/SQL-injection strings, 2,000 fully-random junk transactions |
| Stress | 10,000 transactions: all helpers in **12 ms**, totals consistent, `byDay` sums to expenses, CSV builds 10,001 lines; 1,000 subscriptions finite |
| localStorage corruption | Truncated JSON, empty string, wrong-type JSON (string/number/null/bool/array), throwing storage, **each key individually corrupt, all keys corrupt at once** — all load demo/safe defaults, no crash; totals stay finite; every loaded state formats + exports without throwing |
| Rates | Hung fetch aborts at **16,014 ms** (8 s × 2 sources); `pickRates` 500 hostile inputs, 0 throws |
| Rapid switching | 1,000 currency/language/month switches incl. hostile values: currency/language/month always valid afterwards, demo totals still exact, < 1 s; `SET_BILL_ALERT_DAYS` NaN ignored, 999 clamped to 30 |
| **Brutal harness** | **109 pass / 0 fail** |
| **Updated failure harness** | **102 pass / 0 fail / 0 expected crashes** (was 89 pass + 6 confirmed crashes) |
| **Build** | `tsc -b && vite build` passes, 55 modules, **no warnings**, dist JS 226.58 KB |

## New flaws found in round 2 (and fixed)

- **N1 — Debt/goal inline inputs stored Infinity.** `DebtPayoff.tsx` /
  `SavingsGoals.tsx` used `Math.max(0, Number(v) || 0)`; `Infinity`
  passes that check, lands in state, and `JSON.stringify` turns it into
  `null` on save. Fixed: both inputs now use `safeMoney()` (0 for
  NaN/Infinity/>$1bn, rounded to cents).
- **N2 — Subscriptions form had no amount cap.** `1e21` was accepted
  (`Number.isFinite` passes). Fixed: `amount > MAX_AMOUNT` rejected.
- **N3 — Harness self-check (test bug, not app bug).** The round-1
  harness extracted `loadInitial` alone, but it now depends on
  module-level helpers; corrupt cases silently fell back to demo data
  inside `loadInitial`'s try/catch, masking real failures. Both harnesses
  now extract the full dependency closure (`isObject`, `validList`,
  `sanitizeTransaction`) and pass the real helpers in as parameters.

## Deliberately NOT fixed / still open

- Visual/mobile click-through in a real browser (no display here — GUI
  verified headless only; `flet run --web`-style render smoke test does
  not exist for this app).
- Editor round-trip drift ≤ $0.01 in non-USD currencies (accepted,
  within a cent).
- No JSON backup/restore, no delete confirmation/undo, no recurring
  transactions, no CI wiring for the two harnesses (they exist and pass;
  nobody runs them automatically yet).
- Dependencies still one major behind (React 18 → 19, Vite 5 → 8,
  TS 5.9 → 7); `npm audit` still blocked by the registry (403).
- `ErrorBoundary` catches render errors only, not event-handler errors
  (React limitation); CSV export in a click handler is now sanitised,
  so it cannot throw.

# Round 3 — most brutal testing yet + every flaw fixed (2026-11-27)

New harness: `app/tests/brutal3-tests.ts` (70 checks). Run:
`esbuild tests/brutal3-tests.ts --bundle --format=esm --platform=node
--outfile=/tmp/brutal3-tests.mjs && node --expose-gc /tmp/brutal3-tests.mjs`

## Round-3 brutal testing (before fixes)

| Area | Result |
|---|---|
| Fuzz | **157,600 calls, 240 unexpected throws** (all one bug: `fromUsdCents` on BigInt/Symbol) — hostile amounts incl. subnormals, 1e308, BigInt, Symbols, functions; dates `0000-00`/`9999-99`/leap seconds; months `0000-00`/`9999-99`; 1 MB strings, ZWJ emoji, RTL override, lone surrogates, control/null bytes |
| Property checks | P1 totals reconcile (2,000 random sets) ✓ · P2 currency round-trip within 1 cent, all 15 ✓ · P3 CSV round-trip preserves data ✓ · P4 daysInMonth 28–31 + leap rule (2000 leap, 1900/2100 not) ✓ · P5 sort desc + stable for ties ✓ · P6 all 106 i18n keys present + non-empty in all 11 languages ✓ · P7 formatMoney clean across 11 langs × 15 currencies × 12 months ✓ · P8 sum(expensesByDay) == totalExpenses ✓ |
| State-machine abuse | 10,000 random reducer actions with hostile payloads: **0 throws, but 64/100 snapshots invalid, 106 React render-killer rows** (non-string name/category, non-finite amounts in state) |
| Storage abuse | 5.8 MB junk loads in < 2 s, totals finite; duplicate JSON keys, `__proto__`/`constructor` payloads (no prototype pollution), null bytes, 500-deep nesting, sequential tab loads — all safe |
| Rates abuse | 100-currency payload, 10 MB payload, array/string/null/nested bodies, duplicate keys, string rates — all handled; **Infinity rates accepted, `€∞` reached the UI; invalid `fetchedAt` in cache produced an Invalid Date** |
| UI-logic probes | Raw reduces in NetWorth/MealGrocery/BillsTracker totals; uncapped DebtPayoff progress; raw `${w.amount}` in challenge buttons; 'later' bills mislabelled "Upcoming"; no amount cap in Bills/MealGrocery forms; untrimmed names; unpadded dates; `uid()` collision risk |
| Performance | 100,000 transactions: helpers 253 ms, CSV 100,001 lines < 5 s, linear scaling (100k ≈ 13× the 10k time); heap growth 0.03 MB over 1,000 add/delete cycles — no leak |
| Security | No `dangerouslySetInnerHTML`/`innerHTML`/`eval` in src; XSS strings survive CSV/JSON round-trips as plain data, never executed (React escapes text children) |
| **Brutal-3 harness (pre-fix)** | **41 pass / 25 fail** |

## New flaws found in round 3 (and fixed)

- **R3-1 — CRITICAL (data loss, introduced by the round-2 reducer rewrite): `DELETE_TRANSACTION` used `t.id === action.id` instead of `!==`.** Deleting one transaction deleted every OTHER transaction and kept only the deleted one. Caught by the round-3 perf check (demo totals after 1,000 add/delete cycles). Fixed: `!==`. Regression checks added (delete removes exactly one row; unknown id removes nothing; same for bills/subscriptions). The other two DELETE cases were correct.
- **R3-2 — Reducer accepted hostile payloads verbatim.** ADD/UPDATE actions stored NaN/Infinity amounts, objects for names/categories, duplicate ids — 64/100 state-machine snapshots invalid, 106 rows that would throw in React ("Objects are not valid as a React child"). Fixed: the reducer now sanitises every add/update payload (`sanitizeTransaction`, new `sanitizeBill`/`sanitizeSubscription`/`sanitizeDebt`/`sanitizeGoal`/`sanitizeGrocery` in `store.tsx`); invalid payloads are dropped, duplicate ADD ids get a fresh id. State-machine abuse now: 0 invalid snapshots, 0 throws, 0 render-killer rows over 10,000 actions.
- **R3-3 — `fromUsdCents` threw TypeError on BigInt/Symbol** (`cents / 100` coerces). All 240 fuzz throws. Fixed: same total guard as `toUsdCents` (non-number/non-finite → 0, `-0` normalised).
- **R3-4 — `expensesByDay` NaN-poisoned and drifted from totals.** It accumulated raw `t.amount`: one NaN row made the whole array NaN, and sub-cent amounts (0.005) showed as 0.005 here but 0.01 in `totalExpenses`. Fixed: sums in integer cents via `toUsdCents`, returns `fromUsdCents` per day.
- **R3-5 — `averageDailySpend` counted fake days and divided the wrong total.** `parseInt('15xyz')` counted as day 15 and '31' counted in February; worse, it divided the FULL total (including invalid-date rows) by the valid-day count — the old tests even encoded the inconsistent 280/15 = $18.67 while `expensesByDay` summed to 90. Fixed: only `isValidDay` rows count, and the numerator is the sum of those same rows, so `avg × elapsedDays == sum(expensesByDay)` always (new property check P9, 500 hostile-date sets). Old expectations updated to elapsedDays 3, avg $30.
- **R3-6 — Infinity exchange rates reached the UI as `€∞`.** `pickRates` accepted `Infinity` (`v > 0` passes) and 1e308 — a payload rate of `1e999` parses to Infinity. `rateFor` and `setLiveRates` had the same gap. Fixed: rates must be finite, `0 < rate <= 1e7`, enforced in `pickRates`, `rateFor`, and `setLiveRates` (which now filters to known codes only).
- **R3-7 — Corrupt rates cache produced an Invalid Date.** `readCache` passed `fetchedAt` through unchecked, so `"garbage"` became `new Date('garbage')` and Settings rendered "last update: Invalid Date" while the stale check silently treated it as fresh. Fixed: `readCache` validates the date and re-validates rates through `pickRates`; invalid cache returns null.
- **R3-8 — `loadInitial` kept negative amounts for bills/debts/goals/assets/groceries.** `safeMoney` only rejects non-numbers/non-finite/>$1bn — `-5` passed through. Fixed: new `safeNonNegative` helper, used for all amount-like fields in `loadInitial` (and the reducer sanitizers); debt interest rate clamped to 0–100.
- **R3-9 — Raw totals in three components.** NetWorth `assetTotal`, MealGrocery total, BillsTracker total used raw `.reduce` sums — one NaN row poisoned the displayed total. Fixed: `safeMoney` per row (MealGrocery: `safeMoney(amount) * safeInt(qty)`).
- **R3-10 — Uncapped / negative progress bars.** DebtPayoff `pct` had no 100 cap (negative remaining pushed the bar past 100%); SavingsGoals and CategoryBudgets allowed negative widths. Fixed: all clamped to 0–100.
- **R3-11 — Challenge buttons rendered raw `${w.amount}`** (`$NaN` on a hostile row). Fixed: `safeMoney(w.amount)`.
- **R3-12 — 'Later' bills were badged "Upcoming".** The badge mapped both `later` and `upcoming` to the Upcoming label. Fixed: later bills now show `Due <day>`.
- **R3-13 — Form gaps.** BillsTracker form had no MAX_AMOUNT cap and accepted sub-cent amounts; MealGrocery form had no amount cap and no qty upper bound (qty 1e15 accepted); Subscriptions stored the name untrimmed; Transactions stored the date as typed (`"3"` not `"03"`). Fixed: caps/trim/zero-padding in all four forms.
- **R3-14 — `uid()` collision risk.** `Date.now()` + 6 random base-36 chars (~2 expected collisions per 100k ids). Fixed: `crypto.randomUUID()` with a counter-based fallback.
- **R3-15 — Cosmetic formatting.** `formatMoney(-0)` rendered `-$0.00` (fixed: `-0` normalised to `0` in `toUsdCents`/`fromUsdCents`/`formatCurrency`); `formatPercent(1e21)` rendered `1e+21%` (fixed: grouped digits for ≥1e21).

## Round-3 results (after fixes)

| Harness | Result |
|---|---|
| **Brutal-3 (new)** | **70 pass / 0 fail** (157,600 fuzz calls, 0 throws; 10,000 hostile reducer actions, 0 invalid; 100k-tx perf linear; 5.8 MB storage; rates abuse clean) |
| **Failure harness (updated)** | **102 pass / 0 fail** |
| **Brutal harness (round 2, updated)** | **109 pass / 0 fail** |
| **Build** | `tsc -b && vite build` passes, no warnings, dist JS 228.80 KB |

## Still open (deliberately not fixed)

- Visual/mobile click-through in a real browser (no display here — GUI verified headless only).
- Editor round-trip drift ≤ $0.01 in non-USD currencies (accepted, within a cent).
- No JSON backup/restore, no delete confirmation/undo, no recurring transactions, no CI wiring for the three harnesses (they exist and pass; nobody runs them automatically yet).
- Dependencies still one major behind (React 18 → 19, Vite 5 → 8, TS 5.9 → 7); `npm audit` still blocked by the registry (403).
- `ErrorBoundary` catches render errors only, not event-handler errors (React limitation); CSV export in a click handler is sanitised, so it cannot throw.
- `formatPercent` for values ≥ 1e21 renders grouped digits (e.g. `1,000,000,000,000,000,000,000.00%`) rather than a compact form — cosmetic only, such rates cannot occur from real data (income is capped at $1bn, amounts at $1bn).
