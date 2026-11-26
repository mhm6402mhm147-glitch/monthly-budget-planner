# TEST REPORT — Python native (Flet) Monthly Budget Planner

**App tested:** `~/workspace/monthly-budget-planner-python/` — the `python-native`
branch source (Flet 0.86.5, SQLite, Babel, requests). Main / TypeScript app
untouched. Nothing pushed to GitHub.

**Date:** 2026-11-27 · **Tester:** automated pytest suite + headless probes
**Run:** `/tmp/flet-venv/bin/python -m pytest tests/ -q -p no:cacheprovider`
(or `sh tests/run_tests.sh`)

## 1. Headline result

| | Count |
|---|---|
| Tests collected | **196** (149 test functions, incl. parametrised cases) |
| Passed | **183** |
| Failed | **11 — all real bugs in `src/`** (see §3) |
| Skipped | 2 (read-only-filesystem tests; cannot run as root — permission bits do not block root) |
| Fuzz iterations | **~2,400** random/malformed inputs across the pure functions |
| Test code | 1,520 lines in `tests/` (9 files) vs 5,314 lines in `src/` + `main.py` |

**Bottom line:** the core maths, seed data, i18n, rate fallbacks and all 12
screens are solid. The app has **no crash in the happy path**, but it has
**4 startup/UI crashes reachable from corrupted or unexpected stored data**,
**1 crash on a locked database**, and **1 launch failure in a clean
environment** (`flet run --web` breaks with current FastAPI). Fix the P0/P1
items in §5 before shipping to real users; none of the fixes are large.

## 2. What was tested and how

- **Real code, not just reading.** Every test executes the app's code.
  UI tests drive the actual Flet dialog `on_click` handlers with a fake
  `ft.Page`; the web launch test really starts `flet run --web` and curls it.
- **Database:** empty/seeded DB, zero/negative/huge/fractional amounts,
  unknown currency, invalid dates, empty/whitespace description, 10k-char
  strings, unicode/emoji, SQL-injection strings, duplicates, delete/save of
  nonexistent ids, corrupt/truncated DB file, missing file, read-only
  file/dir, 5-thread concurrent writes (50 rows, none lost).
- **Rates:** mocked `requests.get` — connection error, timeout, HTTP 500,
  malformed JSON, missing `rates` key, wrong base currency, missing currency,
  zero/negative/inf/string rates, hourly cooldown, expired cache, corrupt
  cache setting.
- **i18n:** all 252 keys × 11 languages (every translation present and
  non-empty), missing-key fallback, unknown language, RTL, placeholders.
- **Analytics:** empty month, single transaction, income-only,
  expenses-only, huge numbers, no-income (no division by zero), future
  month, past month, MoM with/without prior month, forecast, anomaly
  edge cases, bill alerts (overdue, next month, Feb 29, day 31/99).
- **Currency:** all 15 currencies, unknown currency, zero/negative rate,
  rounding (half-up), PKR/JPY large numbers, round-trip precision.
- **App logic:** every `ft.Icons.*` name exists in flet 0.86.5 (19 icons),
  all 12 screens render headless with seeded and empty DBs, month picker
  bounds (1000–9998), money formatting in all languages × currencies,
  dashboard with zero income and with $10¹² amounts, search with
  injection/emoji text, bad settings values.
- **Fuzz:** ~2,400 seeded random cases into `totals`, `categories`,
  `analyze`, `month_shift`, `due_date`, `cents_from`, `display_value`,
  `translate`, `bill_alerts`. No unexpected exception types surfaced
  (only the expected `ValueError`/`TypeError`/`KeyError` on garbage).
- **Web launch:** `flet run --web --port 8555` — see §4.

## 3. Crashes and failures found

Severity: **crash** = uncaught exception (app dies / screen dies) ·
**wrong result** = no crash but wrong data shown · **silent bad data** =
bad data accepted without any error.

### B1 — CRASH (high): `Rates.quote()` crashes on a corrupt rates setting
- **Where:** `src/rates.py:55-64` (`quote()`)
- **Inputs:** `exchange_rates` preference set to a non-dict (e.g. `"not-a-dict"`),
  or a quote dict missing `updated`/`source`, or `updated` as a string.
- **Exceptions:** `AttributeError: 'str' object has no attribute 'get'` ·
  `KeyError: 'updated'` · `TypeError: 'str' object cannot be interpreted
  as an integer` (in `datetime.fromtimestamp`)
- **Impact:** `Planner.__init__` calls `quote()` and every `render()` calls
  it again — one corrupt preferences row crashes the app on startup and on
  every screen. Any disk glitch / interrupted write / old-version data can
  produce this.
- **Tests:** `test_corrupt_rates_setting_does_not_crash_quote`,
  `test_rates_setting_with_partial_quote_does_not_crash`,
  `test_rates_setting_with_bad_timestamp`
- **Fix:** validate the stored state — `isinstance(state, dict)`,
  quote is a dict with numeric `rate`/`updated` — and fall back to `FIXED`
  on any malformation. Same validation in `refresh()` (`previous.get(...)`
  also assumes a dict and would raise in the background thread).

### B2 — CRASH (high): app crashes on startup with a bad saved language/currency
- **Where:** `src/app.py:77` (`Planner.__init__` → `rates.quote`) and
  `src/app.py:88-93, 1580` (`money()` / settings `get_currency_name`);
  `src/database.py` (`setting()` → `json.loads`)
- **Inputs:** saved currency `"XXX"` → `KeyError: 'XXX'`; saved language
  `"xx"` → Babel `UnknownLocaleError` in `money()`/settings; saved language
  value that is not valid JSON → `json.JSONDecodeError`.
- **Impact:** the app will not start at all until the user deletes the
  database file (and loses all data). Settings UI only ever writes valid
  values, but a corrupt or hand-edited DB, or a future version change,
  breaks launch.
- **Tests:** `test_planner_init_unknown_currency_in_db`,
  `test_planner_init_unknown_language_in_db`,
  `test_startup_with_corrupt_settings_json`,
  `test_startup_with_unknown_currency_setting`,
  `test_startup_with_unknown_language_setting`
- **Fix:** validate `language`/`currency` on load in `Planner.__init__`
  (fall back to `"en"`/`"USD"` and rewrite the setting); make
  `Database.setting()` return the default on `JSONDecodeError` instead of
  raising.

### B3 — CRASH (medium-high): saving a transaction while the DB is locked
- **Where:** `src/app.py:602` (`editor.save` → `db.save`) —
  `src/database.py:178`
- **Input:** any transaction save while another process/connection holds a
  write lock (second app instance, a backup running, slow disk).
  Reproduced by driving the real dialog Save handler with a
  `BEGIN IMMEDIATE` lock held.
- **Exception:** `sqlite3.OperationalError: database is locked`
  (after the 10 s connect timeout). `editor.save()` catches
  `ValueError`/`InvalidOperation`/`ArithmeticError`/`IntegrityError` only.
- **Fix:** also catch `sqlite3.OperationalError` in `editor.save()` (and
  in `targets.adjust()`), show "Couldn't save — try again", and/or retry
  with backoff. Consider `PRAGMA busy_timeout` / WAL mode.

### B4 — CRASH (medium): Debts/Goals screen crashes when a target is 0
- **Where:** `src/app.py:1198` (`targets()`):
  `progress = (...) / row["target"]`
- **Input:** a debt/goal row with `target == 0`. The DB `CHECK(target > 0)`
  normally forbids it, but any corrupt, legacy or directly-imported row
  crashes the whole screen: `ZeroDivisionError: division by zero`.
- **Fix:** `progress = (...) / row["target"] if row["target"] else 0`.

### B5 — CRASH (low): Settings save crashes on a `None` lead-days value
- **Where:** `src/app.py` (`settings.save`): `int(lead.value)` — only
  `ValueError` is caught; `None` raises
  `TypeError: int() argument must be ... not 'NoneType'`.
- **Note:** a user clearing the field gets `""` (handled, error shown);
  `None` is a framework/programmatic edge, so this is latent rather than
  commonly reachable.
- **Fix:** `int((lead.value or "").strip())` and catch `TypeError` too.

### B6 — SILENT BAD DATA (medium): `month_shift()` silently normalises invalid months
- **Where:** `src/analytics.py` (`month_shift`, used by `analyze`,
  `Planner.shift`, forecast)
- **Inputs:** `"2026-13"` → `"2027-01"`, `"2026-00"` → `"2025-12"`,
  `"11-2026"` → a nonsense year, `"99999-01"` accepted. Meanwhile
  `"bad"` raises `ValueError` — the two behaviours are inconsistent, and
  `analyze("2026-13")` silently computes a forecast for the wrong month.
- **Fix:** validate `YYYY-MM` (regex + `1 <= month <= 12`) and raise
  `ValueError` on anything else.

### B7 — SILENT BAD DATA (medium): fractional cents stored in an INTEGER column
- **Where:** `src/database.py` (`save`/`insert`, `transactions` table)
- **Input:** `amount_usd_cents=10.5` is stored as REAL `10.5` — SQLite
  type affinity does not enforce INTEGER. The integer-cents invariant the
  whole app relies on is broken; totals become floats and money formatting
  can show fractional cents.
- **Fix:** reject non-`int` amounts in `save()` (or coerce explicitly with
  documented rounding), and/or add
  `CHECK(typeof(amount_usd_cents) = 'integer')`.

### B8 — WRONG RESULT (medium): `reset()` does not clear bill payments
- **Where:** `src/database.py` (`reset()` iterates `FIELDS` + `challenge`
  but not `bill_payments`)
- **Impact:** after "Reset demo data", bills that were marked paid stay
  paid for the fresh demo month.
- **Fix:** include `"bill_payments"` in the tables `reset()` clears.

### B9 — WRONG RESULT (low-medium): USD-cent storage loses precision for PKR/JPY
- **Where:** `src/rates.py` (`cents_from` / `display_value`)
- **Example:** PKR 123.45 → stored as 45¢ → displays as PKR 124.32
  (error up to ~1.4 PKR per entry; JPY similar). This is inherent to
  storing everything in USD cents: 1 USD cent = 2.76 PKR.
- **Fix (optional):** also store the original amount + currency per
  transaction and display from that; or store milli-cents internally.

### B10 — CRASH ON LAUNCH IN A CLEAN ENV (high): `flet run --web` broken by dependency drift
- **Where:** dependency set, not app code. See §4.
- **Findings:**
  1. Venv with plain `flet==0.86.5` (what `pyproject.toml` pins):
     `ModuleNotFoundError: No module named 'flet_desktop'` — `flet run`
     cannot start at all.
  2. With `flet[all]==0.86.5` (what `requirements.txt` pins) pip installs
     FastAPI **0.165.0**, and flet-web 0.86.5 then fails with
     `TypeError: FastAPI.__init__() got an unexpected keyword argument
     'openapi_prefix'`.
  3. It works only with `fastapi==0.115.14` — the line that was removed
     from `requirements.txt` as "unused". It was load-bearing for
     `flet run --web`, even though no app code imports FastAPI directly.
- **Fix:** re-add `fastapi==0.115.14` (or a compatible range) to
  `requirements.txt`, align `pyproject.toml` to `flet[all]==0.86.5`, and
  add a CI smoke test that runs `flet run --web` and curls it.

### B11 — SILENT BAD DATA (low): invalid dates stored silently
- **Where:** `src/database.py` — `date` is plain TEXT with no CHECK.
- **Inputs:** `"2026-13-01"`, `"2026-02-30"`, `"not-a-date"` are all
  accepted; such rows then vanish from month filtering (substring match)
  so the user thinks the entry is lost. The editor validates dates, but
  the DB layer does not.
- **Fix:** add a `CHECK` (e.g. `date = strftime('%Y-%m-%d', date)`) or
  validate in `save()`.

### B12 — WRONG RESULT (low): anomaly detector misses single-expense categories
- **Where:** `src/analytics.py` (`analyze`) — an expense is only flagged
  if it has ≥ 2 peers in the same category.
- **Example:** Rent $1,050 is the only Housing expense, so it is never
  flagged — unlike the TypeScript version's z-score detector.
- **Fix:** also flag an expense when it is ≥ max($50, 2 × its category
  budget) or ≥ 2 × the median expense across all categories.

## 4. Launch / web-mode smoke test

| Attempt | Result |
|---|---|
| `flet run --web` with plain `flet==0.86.5` | **FAIL** — `ModuleNotFoundError: No module named 'flet_desktop'` |
| `flet run --web` with `flet[all]==0.86.5` + FastAPI 0.165.0 | **FAIL** — `TypeError: FastAPI.__init__() got an unexpected keyword argument 'openapi_prefix'` |
| Same, after pinning `fastapi==0.115.14` in the venv | **PASS** — server starts, `curl http://127.0.0.1:8555/` returns **HTTP 200**, 3,927-byte Flet HTML shell, no Python traceback in the log |
| Desktop `flet run` (native window) | **Not tested** — no display in this environment |
| Visual / click-through of the GUI in a real browser | **Not tested** — no display/browser here; the served page is the Flutter web shell, the UI itself was only exercised headlessly (all 12 screens render via the fake page) |

## 5. What to update or add — prioritised

### P0 — fix before real users (crashes / cannot launch)
1. **B1+B2 — validate stored settings on load.** Fall back to `en`/`USD`/
   fixed rates on any corrupt preference value; never let a bad settings
   row prevent startup. (~20 lines)
2. **B10 — pin the dependency set.** Re-add `fastapi==0.115.14` to
   `requirements.txt`, make `pyproject.toml` use `flet[all]==0.86.5`,
   and verify a clean-venv install + `flet run --web` smoke test.
3. **B3 — catch `sqlite3.OperationalError` in every dialog save path**
   (`editor.save`, `targets.adjust`, settings save) and show a retryable
   error instead of crashing; consider WAL mode + longer busy timeout.

### P1 — data correctness (wrong / silently bad data)
4. **B6 — validate month strings** (`YYYY-MM`, month 1–12) in
   `month_shift`/`due_date`/`analyze`.
5. **B7 — enforce integer cents** in `Database.save()` (reject or coerce
   non-ints; add a `typeof` CHECK).
6. **B8 — clear `bill_payments` in `reset()`**.
7. **B11 — validate dates at the DB layer**, not only in the editor.
8. **B4 — guard division by `target`** in `targets()`; audit the other
   divisions (`bar()` already guards `maximum == 0`; dashboard guards
   `income == 0`).

### P2 — robustness and quality
9. **Add a startup recovery path for a corrupt DB file:** today a corrupt
   `budget.sqlite3` raises `sqlite3.DatabaseError` and the app never
   starts. Keep a timestamped backup and offer "start fresh" instead of
   dying. (Verified: corrupt/truncated files raise on open.)
10. **Add logging** — there is currently no logging anywhere, so a crash
    in the field leaves no trace. Log exceptions (e.g. to a file next to
    the DB) before showing the error dialog.
11. **Add CI:** run this suite on every push (GitHub Actions, Python 3.12,
    `pip install -r requirements.txt`, `pytest`, plus a
    `flet run --web` + `curl` smoke test). The tests in `tests/` are
    written for exactly this.
12. **B9 — decide on currency precision:** document the PKR/JPY rounding
    limit, or store the original amount/currency per transaction.
13. **B12 — improve the anomaly detector** (single-expense categories).
14. **B5 — guard `int(lead.value)`** against `None` (one line).
15. **Align the two dependency files** (`requirements.txt` vs
    `pyproject.toml`: `flet[all]` vs plain `flet`) and add a lockfile.

### P3 — features worth adding (in order of value)
16. **CSV export** (like the TypeScript app has) — the clean schema
    (`date, amount_usd, currency, exchange_rate, category, payment_method,
    type, description`) is already there; export is a small addition and
    feeds the data-science portfolio story.
17. **Data backup / restore** (export/import the SQLite file) — pairs with
    the corrupt-DB recovery in item 9.
18. **Recurring-transaction support** — subscriptions/bills exist but are
    not auto-posted to Transactions.
19. **Noto Sans Bold** — only the regular font is bundled, so bold text
    falls back to a system font.
20. **Pre-mark the 52-week challenge** like the TypeScript app does
    (currently starts at 0 weeks saved; target is still $1,378).
21. **Fixed demo month (2026-11)** instead of the dynamic current month,
    so first-run screenshots match the portfolio/README numbers.
22. **Visual/mobile test pass** — run the app in a real browser/phone and
    click through every screen; headless rendering cannot catch layout
    or font issues.

## 7. Fixes applied — 2026-11-27 (after the test run above)

All P0/P1 items from §5 were fixed in `src/`, `requirements.txt` and
`pyproject.toml`. Main / TypeScript app untouched. Nothing pushed to GitHub.

| # | Bug | Fix (file) |
|---|---|---|
| P0-1 | B1 — `Rates.quote()` crashed on corrupt rates setting | `src/rates.py`: `state()` returns `{}` unless the stored value is a dict; `quote()` validates each quote (dict, numeric positive `rate`, numeric `updated`) and falls back to `FIXED` (unknown currency → USD rate 1); `refresh()` guards non-dict / non-numeric `previous`, `attempt` and `quotes` |
| P0-1 | B2 — bad saved language/currency crashed startup | `src/app.py` `Planner.__init__`: validates `language` ∈ `LANGUAGES` (else `"en"`), `currency` ∈ `FIXED` (else `"USD"`), `bill_lead_days` int 1–30 (else `7`); bad values are rewritten in the DB. `src/database.py` `setting()`: returns the default on `JSONDecodeError` instead of raising |
| P0-2 | B10 — `flet run --web` broken in a clean env | `requirements.txt`: re-pinned `fastapi==0.115.14` with a comment explaining it is load-bearing for flet-web 0.86.5 (`openapi_prefix`). `pyproject.toml`: aligned to `flet[all]==0.86.5` + `fastapi==0.115.14` |
| P0-3 | B3 — save crashed on a locked DB | `src/app.py`: `editor.save`, `targets.adjust` save and settings save all catch `sqlite3.OperationalError` and show "Unable to save. Check the values and try again." instead of crashing |
| P1-4 | B6 — `month_shift` silently normalised invalid months | `src/analytics.py`: new `_parse_month()` — strict `YYYY-MM` regex + month 01–12, raises `ValueError` on `"2026-13"`, `"11-2026"`, `"bad"`; used by `month_shift()`, `due_date()` and `analyze()` |
| P1-5 | B7 — fractional cents stored as REAL | `src/database.py` `save()`: new `_int_cents()` rounds fractional amounts half-up to integer cents (10.5 → 11); bools/non-numbers rejected |
| P1-6 | B8 — `reset()` left bill payments | `src/database.py` `reset()`: now also deletes `bill_payments` |
| P1-7 | B4 — Debts/Goals crashed on target 0 | `src/app.py` `targets()`: `progress = ... / target if target else 0` |
| P1-8 | B11 — invalid dates stored silently | `src/database.py` `save()`: strict real-calendar `YYYY-MM-DD` validation (`"2026-13-01"`, `"2026-02-30"`, `"not-a-date"` rejected with `ValueError`) for any table with a `date` field |

### Test results after the fixes

- **Before:** 183 passed / 11 failed / 2 skipped (196 collected).
- **After the code fixes, before touching the tests:** 181 passed / 13 failed.
  The 11 original failures were fixed (10 now pass; `test_fractional_cents_rejected`
  still failed because it asserted rejection, while the fix rounds per the
  task). The 3 extra failures were tests that had been written to document
  the buggy behaviour (asserting the crash) — they fail precisely because
  the bug is gone. Those 13 tests were updated to assert the fixed
  behaviour, each marked "Fixed (B…)" in its comment.
- **Final suite:** **194 passed / 0 failed / 2 skipped** (196 collected).
  Command: `/tmp/flet-venv/bin/python -m pytest tests/ -q -p no:cacheprovider`.
  The 2 skips are unchanged (read-only-filesystem tests, cannot run as root).
- **Web smoke test:** clean venv in `/tmp` (`pip install -r requirements.txt`
  → flet 0.86.5, fastapi 0.115.14), `flet run --web --port 8556` →
  `curl http://127.0.0.1:8556/` returns **HTTP 200**, 3,927-byte Flet HTML
  shell, no traceback in the log. (Note: `/tmp` is a 512 MB tmpfs and was
  90% full during the venv install; old `/tmp/chatgpt-*` extracts were
  removed to make room.)

### Deliberately not fixed (out of scope for this round)

- **B5** (settings save `int(None)` → `TypeError`): still present, still
  covered by `test_settings_save_with_none_lead_days_raises` (passes).
  One-line fix, listed as P2 item 14 in §5.
- **B9** (PKR/JPY rounding from USD-cent storage), **B12** (anomaly detector
  misses single-expense categories), P2 items 9–11 (corrupt-DB recovery,
  logging, CI) and all P3 features: unchanged, see §5.

## 8. Round 2 — remaining fixes + brutal re-test (2026-11-27)

All 7 items left open after round 1 were fixed, then the app was tested
again much harder: 5,000+ fuzz inputs, 10,000-row stress, 100 concurrent
writers, every corruption variant. Main / TypeScript app untouched.
Nothing pushed to GitHub.

### Fixes applied

| # | Bug / feature | Fix (file) |
|---|---|---|
| R2-1 | B5 — settings save crashed on `int(None)` | `src/app.py` settings save: `int((lead.value or "").strip())`, catches `TypeError` too, and logs the failure |
| R2-2 | B9 — PKR/JPY precision loss | `src/database.py`: new `amount_original` column on `transactions` (with migration for old databases), validated in `save()` (non-finite/negative rejected); editor stores the exact entered amount and shows it when editing; transaction rows display the exact original when the entry currency is the display currency. Totals still use USD cents |
| R2-3 | B12 — anomaly detector missed lone expenses | `src/analytics.py` `analyze()` gains a `budgets` parameter and two new rules: >= max($50, 2x median expense across ALL categories) and >= max($50, 2x category budget). Rent $1,050 (only Housing expense) is now flagged; the $50 floor still applies; a row is never flagged twice |
| R2-4 | Corrupt-DB startup recovery | `src/database.py`: `Database.__init__` catches `sqlite3.DatabaseError`, moves the corrupt file to a timestamped `budget.sqlite3.corrupt-<stamp>` backup, logs it, and starts fresh with seeded demo data. `connect()` also recreates the schema if the file was deleted mid-run, so a deleted database degrades to empty data instead of "no such table" |
| R2-5 | Logging | New `src/applog.py`: exceptions are written to `budget.log` next to the database (never raises, even if the log is unwritable). Wired into editor save, targets adjust, settings save, rates refresh failures, and corrupt-DB recovery |
| R2-6 | CSV export | `src/database.py` `export_transactions_csv(month)`: UTF-8 BOM, columns `date, amount_usd, currency, exchange_rate, category, payment_method, type, description`, proper quoting; amounts derived from integer cents so the file agrees with in-app totals. Settings gains an "Export data" panel that writes `transactions-<month>.csv` next to the database |
| R2-7 | 52-week challenge pre-marked | `src/database.py` `seed()`: weeks 1–20 are pre-marked ($210 saved), like the TypeScript app; target stays $1,378 |

### New flaw found during brutal testing — and fixed

| # | Flaw | Fix |
|---|---|---|
| R2-8 | `Database.save()` passed arbitrary Python objects (lists, dicts, Decimals) straight to SQLite, which raised `sqlite3.ProgrammingError` from deep inside a save — a crash the editor's handlers did not catch | New `_validate_values()` in `src/database.py`: text fields must be `str`, integer fields must be `int` (integral floats/Decimals coerced), `exchange_rate` must be a finite positive number. Bad values now raise `ValueError` at the DB layer. Two existing rate tests were updated: a zero/negative rate is still rejected, just by the validator instead of the DB CHECK |

### Test results after round 2

- **Final suite: 223 passed / 0 failed / 2 skipped** (225 collected).
  Command: `/tmp/flet-venv/bin/python -m pytest tests/ -q -p no:cacheprovider`.
  New file `tests/test_round2.py` (30 tests) covers all 7 fixes plus the
  brutal suite. The 2 skips are unchanged (read-only-filesystem tests,
  cannot run as root).
- **Brutal fuzz:** 5,000 random/malformed inputs into the pure functions
  (NaN, ±inf, 1e308, huge ints, None, bytes, lists, dicts, 10k-char
  strings, emoji, RTL text, invalid dates/months) plus 1,000 into
  `Database.save` — no unexpected exception types.
- **Stress:** 10,000 transactions inserted and totalled in under 10s;
  1,000 subscriptions; 100 threads × 5 concurrent writes, 0 errors,
  0 lost rows; 10,000 rate conversions in under 5s; 200 rapid
  language/currency switches with no drift.
- **Corruption:** random bytes, binary garbage, 5,000 NUL bytes, truncated
  file, zero-byte file, missing tables, deleted file mid-run — all
  recover or degrade gracefully; every recovery leaves a timestamped
  backup and a `budget.log` entry.
- **Web smoke test:** fresh venv from `requirements.txt`
  (flet 0.86.5, fastapi 0.115.14), `flet run --web --port 8557` →
  `curl http://127.0.0.1:8557/` returns **HTTP 200**, 3,927-byte Flet
  HTML shell, no traceback in the log. Server stopped afterwards.
- **Still not tested:** desktop `flet run` (native window) and a visual /
  mobile click-through in a real browser — no display here; the GUI was
  verified headless only (all 12 screens render via the fake page).

### Deliberately not fixed (out of scope for this round)

- CI (GitHub Actions running pytest + the web smoke test on every push)
  — the tests are written for it; the workflow file is not.
- Recurring transactions (subscriptions/bills are not auto-posted).
- Noto Sans Bold is still not bundled (bold falls back to a system font).
- Fixed demo month (2026-11) instead of the dynamic current month.

## 9. Round 3 — the most brutal round yet (2026-11-27)

100,000-input fuzz, property checks, 10,000 random DB op sequences,
storage abuse (directory / /dev/null symlink / disk-full / locked DB),
200-thread concurrency, two processes, a full UI sweep (11 languages ×
15 currencies × 12 screens), and 100,000-transaction performance.
Main / TypeScript app untouched. Nothing pushed to GitHub.

### Flaws found — and fixed

| # | Flaw (severity) | Exact trigger | Fix (file) |
|---|---|---|---|
| R3-1 | CRASH: `Rates.quote()` raises OSError on a corrupt stored timestamp (high) | `exchange_rates` quote with `updated = 10**18` (or negative, or NaN) → `datetime.fromtimestamp()` raises `OSError: Value too large`; `render()` calls `quote()` on every screen, so the app never starts | `src/rates.py` `_valid_quote()`: timestamps must satisfy `0 <= updated <= 4102444800` (1970–2100), else fall back to fixed rates |
| R3-2 | CRASH: settings screen raises OverflowError on a huge stored retry (high) | `attempt = 10**18` → `retry ≈ 10**18` → `timedelta(seconds=retry)` overflows; a NaN attempt made `retry` NaN | `src/rates.py` `quote()`: retry clamped to `[0, 3600]`; NaN attempts treated as 0 |
| R3-3 | DATA LOSS: a locked/unwritable database was "recovered" by moving it aside (high) | `OperationalError` is a subclass of `DatabaseError`, so the round-2 recovery path caught a merely-locked DB, moved the live file to a `.corrupt-*` backup and re-seeded a fresh database | `src/database.py` `__init__`: `OperationalError` is caught *before* `DatabaseError` — no backup, no retry; the failure is logged to `budget.log` and the original error re-raised (types preserved, so existing tests still pass). Same for an uncreatable parent directory (`FileExistsError`) |
| R3-4 | CRASH: one hand-corrupted row crashed the whole dashboard (medium) | Direct SQL: `amount_usd_cents='abc'` → `totals()` TypeError; `amount_usd_cents=10.5` (REAL) → CSV `InvalidOperation`; bad `date`/`exchange_rate` → crashes in `transaction_row`/`money()`. SQLite type affinity lets TEXT land in INTEGER columns (CHECKs compare text as greater than any number) | `src/database.py` `_sanitize_row()` used by `rows()`: integral floats and digit strings are coerced to int; unusable rows are skipped and logged to `budget.log` instead of crashing the app. (SQLite CHECKs already block bad `type` and bad currency length, verified by probe.) |
| R3-5 | CRASH: `money()` raises InvalidOperation on huge values (medium) | `money(10**100)`; grocery cost = max-int qty × max-int unit price (~10**37) — Babel's `format_currency` quantizes with the 28-digit decimal context | `src/app.py` `_format_money()`: retry with a 60-digit decimal context, then fall back to a plain `f"{currency} {value:,.2f}"` string. All `money()` / `money_original()` paths covered, including the USD whole-dollar path and the `quantize()` check |
| R3-6 | CRASH: int64 overflow escapes as OverflowError (medium) | `db.save(amount_usd_cents=2**63)` or `10**100`; grocery `qty=99999999999999999999` in the editor (NUMBER_FIELDS had no cap, and `editor.save` did not catch OverflowError) | `src/database.py`: `_int_cents()` and `_validate_values()` reject values outside the int64 range with ValueError; `editor.save` / `targets.adjust` also catch `OverflowError` and `sqlite3.DatabaseError` |
| R3-7 | CRASH: month arithmetic produces invalid months at the range edges (medium) | `month_shift("9999-12", 1)` → `"10000-01"`; `analyze("9999-12")` then crashed the analytics screen in `month_title()`; `month_shift("2026-11", 10**18)` → a 20-digit year | `src/analytics.py`: `_parse_month()` bounds years to 1000–9998 (matching `_valid_date`); `month_shift()` raises ValueError when the result year leaves that range, and rejects non-int offsets. `analyze()` treats 1000-01 (no prior month) and 9998-12 (no next month) as boundaries instead of shifting past them. `app.shift()` treats an out-of-range shift as "stay put" |
| R3-10 | SILENT BAD DATA: `save()` accepted values the editor rejects (medium) | `budgets`/`groceries` with `month="bad"` (rows then vanish from month views — same class as B11); blank `name` / `payment_method`; `meals` slot `"Brunch"`; `exchange_rate=1e308`; `amount_original=1e308` | `src/database.py` `save()`: strict YYYY-MM validation for `month` fields, non-blank `name` and `payment_method`, meal slot must be one of Breakfast/Lunch/Dinner/Snack, `exchange_rate <= 10**7`, `amount_original <= 10**12`. Deliberately unchanged: unknown 3-letter currencies and empty categories stay accepted at the DB layer (existing tests document that design decision, and the rates/display layers handle them) |
| R3-11 | CRASH: UI handlers raised on a locked/corrupt database (medium) | Delete (via `confirm`), bill toggle, challenge toggle, grocery checkbox toggle, and `rates.refresh()` under a locked DB raised `OperationalError` into the Flet event loop / background task | `src/app.py`: `confirm()`'s action, the three toggles, and `rates.refresh()` (new wrapper) catch `sqlite3.Error`, log it, and stay put instead of crashing |
| R3-12 | SILENT BAD DATA: `reset("bad")` seeded invisible rows (low) | `seed()` built dates like `"bad-01"`, which match no month filter | `src/database.py`: `reset()` and `seed()` validate the month with `_valid_month()` and raise ValueError |
| R3-13 | PERFORMANCE CLIFF: analytics was O(n²) (medium) | 10,000 expenses in one category → analytics screen took **10.97 s**: the anomaly loop rebuilt and re-sorted the peer list for every row | `src/analytics.py`: sort each category once and derive each row's peer median in O(log n) via `bisect` + index arithmetic (`_peer_threshold()`). Verified equivalent to the old rule on 300 random sets. Analytics with 10,000 rows now takes **0.12 s** |
| R3-14 | SILENT BAD DATA: `change_balance` stored a REAL in an INTEGER column (low) | `change_balance("debts", id, 10.5)` → amount became `950010.5` | `src/database.py` `change_balance()`: `signed_cents` must be an int inside the int64 range, else ValueError |
| R3-15 | PERFORMANCE: transactions screen rendered all rows (low) | 10,008 rows → render took **3.93 s** headless (all rows built as Flet controls) | `src/app.py` `transactions()`: paginated — 200 rows at a time with a "Show more" button (+200 per click); the limit resets on a new search/filter. Render now takes **0.50 s** |
| R3-16 | HANG: rates fetch had no overall deadline (low) | A server dribbling one byte every few seconds defeats the (4, 5) per-read timeout and hangs `refresh()` indefinitely in its background thread | `src/rates.py` `refresh()`: streamed read with a 15 s overall deadline and a 1 MB body cap (raises `Timeout` / `ValueError`, treated as a failed source). The test mock in `tests/test_rates.py` gained `iter_content()` to match the real response interface |

### What the brutal round proved (no flaw)

- **100,000-input fuzz** of all pure functions (NaN, ±inf, 1e308, 10**100, 1 MB strings, emoji/ZWJ/RTL/control chars, SQL strings, format strings, Decimals, Fractions): **0 unexpected exceptions**.
- **Property checks:** totals equal the sum of parts (200 random sets); currency round-trip worst error **0 cents** over 5,000 trials; month shifting reversible within the supported range; CSV export round-trips totals exactly ($3,550.00 / $2,131.00); the anomaly detector flags a dominating largest expense.
- **10,000 random DB op sequences** (insert/update/delete/reset/invalid payloads, random order): totals always reconcile, invalid inserts never change the row count.
- **200 threads × 10 mixed read/write ops:** 0 errors, 0 lost rows (8 + 1,000). **Two processes** writing the same DB: 8 + 40 rows, no loss.
- **Storage abuse:** DB path is a directory / parent is a file / symlink to /dev/null → clean errors, user data untouched, no spurious `.corrupt-*` backups; disk-full (ulimit) → clean `OperationalError`; journal deleted mid-transaction → commit raises but the row survives; 5 MB settings values round-trip in 0.03 s; prototype-style setting keys are harmless.
- **UI sweep:** all 11 languages × 15 currencies × 12 screens render (9.8 s), plus months 2026-01…12, 1000-01 and 9998-12 on analytics — no failures. XSS strings (`<script>alert(1)</script>`) render as plain `ft.Text` and survive CSV round-trips as text.
- **Performance:** 100,000 transactions inserted in 0.31 s, fetch + totals in 2.05 s, CSV export (5.9 MB) in 3.32 s; no quadratic behaviour left (totals over 10k rows: 0.002 s).
- **Rates abuse:** responses that are arrays/strings/null, rates as strings/objects/NaN/inf/bools, 100 currencies, missing keys, wrong base — all fall back to fixed rates; 10 concurrent refreshes: 0 errors.

### Test results after round 3

- **Final suite: 272 passed / 0 failed / 2 skipped** (274 collected, 91 s).
  Command: `/tmp/flet-venv/bin/python -m pytest tests/ -q -p no:cacheprovider`.
  New file `tests/test_round3.py` (49 tests) covers every fix above plus the
  fuzz, property, sequence, concurrency, sweep and performance suites. The
  2 skips are unchanged (read-only-filesystem tests, cannot run as root).
- **Web smoke test:** fresh venv from `requirements.txt`
  (flet 0.86.5, fastapi 0.115.14), `flet run --web --port 8558` →
  `curl http://127.0.0.1:8558/` returns **HTTP 200**, 3,927-byte Flet
  HTML shell, 0 tracebacks in the log. Server stopped afterwards.
  (Note: `/tmp` is a 512 MB tmpfs; the first smoke-test attempt failed
  with "No space left on device" because two venvs + pytest caches
  filled it. Cleaned up and re-ran cleanly — not an app issue.)
- **Still not tested:** desktop `flet run` (native window) and a visual /
  mobile click-through in a real browser — no display here; the GUI was
  verified headless only (all 12 screens render via the fake page).

### Deliberately not fixed (out of scope for this round)

- CI (GitHub Actions running pytest + the web smoke test on every push)
  — the tests are written for it; the workflow file is not.
- Recurring transactions (subscriptions/bills are not auto-posted).
- Noto Sans Bold is still not bundled (bold falls back to a system font).
- Fixed demo month (2026-11) instead of the dynamic current month.
- A database path that cannot be opened at all (directory, /dev/null,
  disk full) still prevents startup — by design; the failure is now
  logged and the original error type is preserved, and a locked
  database is never moved aside.

## 6. What passed (strengths — no action needed)

- Seed data totals exact: $3,550 / $2,131 / $1,419 / 39.97%; subs $319.27;
  debt $13,500; savings $2,770 of $9,000; net worth $58,370.
- All 252 i18n keys translated in all 11 languages, no empty strings,
  RTL correct for Arabic/Urdu, placeholders substitute in every language.
- All 19 `ft.Icons.*` names exist in flet 0.86.5; all 12 screens render
  headless with seeded and empty databases.
- Rate fallback chain works end-to-end (primary → Frankfurter → fixed),
  including HTTP 500, malformed JSON, missing keys, wrong base, timeout,
  connection error, and the 1-hour cooldown; zero/negative/inf/string
  rates are filtered out.
- Conversion maths correct for all 15 currencies (half-up rounding);
  large PKR/JPY amounts convert correctly (modulo the B9 precision note).
- SQL injection safe (all queries parameterised); unicode/emoji and
  10,000-char strings stored and read back exactly; duplicates allowed;
  delete/save of nonexistent ids are safe no-ops.
- Concurrent writes: 5 threads × 10 inserts, 0 errors, 0 lost rows.
- CHECK constraints hold: negative amounts, zero/negative rates, bad
  currency length, empty/whitespace description, bad transaction type,
  bill day 0/32, grocery qty 0, paycheck over-allocation — all rejected.
- Analytics: empty/single/income-only/expense-only/huge months, MoM,
  forecast, burn rate (incl. past-month full-month days and future-month
  `None`), bill alerts (overdue, next month, Feb 29 clamp).
- Editor validation: empty amount/date shows an error and keeps the
  dialog open (verified by driving the real handler); "Pay down" with an
  empty field shows an error instead of crashing.
- Fuzz: ~2,400 random/malformed inputs produced no unexpected exception
  types and no hangs.
