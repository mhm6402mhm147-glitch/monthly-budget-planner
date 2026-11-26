# Test suite — Python native (Flet) Monthly Budget Planner

Run: `sh tests/run_tests.sh` or
`/tmp/flet-venv/bin/python -m pytest tests/ -q -p no:cacheprovider`

Requires: Python 3.10+, `flet==0.86.5`, `requests`, `Babel`, `pytest`
(all present in `/tmp/flet-venv`). No network is needed — live-rate tests
mock `requests.get`.

## Files

| File | Area |
|---|---|
| `conftest.py` | Fixtures: seeded DB, empty DB, `FakePage` stand-in for `ft.Page` |
| `test_database.py` | DB edge cases, corruption, concurrency, CHECK constraints |
| `test_rates.py` | Live-rate failures, cache, conversion maths |
| `test_i18n.py` | All 11 languages, missing keys, RTL, placeholders |
| `test_analytics.py` | Empty/single/huge months, MoM, forecast, anomalies, bills |
| `test_app_logic.py` | Icons, all 12 screens, month handling, money, bad settings |
| `test_ui_dialogs.py` | Real dialog `on_click` handlers driven headlessly |
| `test_startup.py` | Corrupt settings/DB, double start, default path |
| `test_fuzz.py` | Random/malformed input into the pure functions (~2,400 cases) |
| `test_round3.py` | Round 3: 100k-input fuzz, property checks, DB op sequences, storage abuse, 200-thread concurrency, two processes, UI sweep, 100k-row performance (49 tests) |

## Latest result (2026-11-27)

**274 collected — 272 passed, 0 failed, 2 skipped.**
All flaws found in rounds 1–3 are fixed and covered by tests; see
`../TEST_REPORT.md` (§7–§9). The 2 skips are read-only-filesystem tests that cannot
run as root (permission bits do not block root).
