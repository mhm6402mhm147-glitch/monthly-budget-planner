"""Round 2 tests: the 7 fixes from the task, plus brutal fuzzing,
stress and corruption tests that go beyond round 1.

Run: /tmp/flet-venv/bin/python -m pytest tests/test_round2.py -q
"""

import csv
import io
import os
import random
import sqlite3
import threading
import time
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from conftest import FakePage, save_with_busy_retry, tx
from src.analytics import analyze, categories, month_shift, totals
from src.app import Planner
from src.database import Database
from src.i18n import LANGUAGES, translate
from src.rates import FIXED, cents_from, display_value
from test_ui_dialogs import Ev, find_button


# ---------------------------------------------------------------- B9: original amount

def test_pkr_amount_round_trips_exactly(db):
    """PKR 123.45 stored as 45 USD cents used to display as PKR 124.32.
    With the original amount stored, the exact entered value survives."""
    data = tx(date="2026-11-05", amount=45, currency="PKR", rate=276.27,
              desc="Chai")
    data["amount_original"] = 123.45
    db.save("transactions", data)
    row = next(r for r in db.rows("transactions", "2026-11")
               if r["description"] == "Chai")
    assert row["amount_original"] == pytest.approx(123.45)
    assert row["amount_usd_cents"] == 45  # totals still use USD cents
    assert totals(db.rows("transactions", "2026-11"))[1] == 213100 + 45


def test_original_amount_validation(db):
    for bad in (-1, "123.45", True, float("nan"), float("inf")):
        data = tx()
        data["amount_original"] = bad
        with pytest.raises((ValueError, TypeError)):
            db.save("transactions", data)


def test_old_database_gains_amount_original_column(tmp_path):
    """A database created by the pre-B9 schema (no amount_original
    column) is migrated on open instead of breaking."""
    path = tmp_path / "old.sqlite3"
    conn = sqlite3.connect(path)
    conn.executescript(
        "CREATE TABLE preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL);"
        "CREATE TABLE transactions (id INTEGER PRIMARY KEY, date TEXT NOT NULL,"
        " amount_usd_cents INTEGER NOT NULL, currency TEXT NOT NULL,"
        " exchange_rate REAL NOT NULL, category TEXT NOT NULL,"
        " payment_method TEXT NOT NULL, type TEXT NOT NULL,"
        " description TEXT NOT NULL);"
    )
    conn.commit()
    conn.close()
    db = Database(path, month="2026-11")
    cols = {r[1] for r in sqlite3.connect(path).execute(
        "PRAGMA table_info(transactions)")}
    assert "amount_original" in cols
    assert len(db.rows("transactions", "2026-11")) == 8  # seeded after migrate


def test_transaction_row_shows_original_amount(db):
    """A PKR row viewed in PKR shows the exact entered amount."""
    db.set_setting("currency", "PKR")
    data = tx(date="2026-11-05", amount=45, currency="PKR", rate=276.27,
              desc="Chai")
    data["amount_original"] = 123.45
    db.save("transactions", data)
    app, _ = Planner(FakePage(), db), None
    app.currency = "PKR"
    row = [r for r in db.rows("transactions", "2026-11")
           if r["description"] == "Chai"][0]
    assert "123.45" in app.transaction_amount(row)
    assert "124.32" not in app.transaction_amount(row)


def test_editor_saves_original_amount(db):
    """Entering PKR 123.45 in the real editor stores both the USD cents
    and the exact original amount."""
    db.set_setting("currency", "PKR")
    page = FakePage()
    app = Planner(page, db)
    app.edit_transaction()
    dialog = page.dialogs[-1]
    inputs = [c for c in dialog.content.content.controls if hasattr(c, "value")]
    # Fields: description, type, amount, date, category, payment method.
    for control, value in zip(inputs, ["Chai", "Expense", "123.45",
                                       "2026-11-05", "Food", "Card"]):
        control.value = value
    find_button(dialog, "Save")(Ev())
    row = [r for r in db.rows("transactions", "2026-11")
           if r["description"] == "Chai"][0]
    assert row["amount_original"] == pytest.approx(123.45)
    assert row["currency"] == "PKR"
    # 123.45 PKR at the fixed 280 rate = 44.09 cents -> 44.
    assert row["amount_usd_cents"] == 44


def test_editor_shows_original_amount_when_editing(db):
    db.set_setting("currency", "PKR")
    data = tx(date="2026-11-05", amount=44, currency="PKR", rate=280.0,
              desc="Chai")
    data["amount_original"] = 123.45
    db.save("transactions", data)
    page = FakePage()
    app = Planner(page, db)
    row = [r for r in db.rows("transactions", "2026-11")
           if r["description"] == "Chai"][0]
    app.edit_transaction(row)
    dialog = page.dialogs[-1]
    inputs = [c for c in dialog.content.content.controls if hasattr(c, "value")]
    assert inputs[2].value == "123.45"  # amount field, not the 44-cent value


# ---------------------------------------------------------------- B12: anomalies

def _seed_like():
    return [
        {"id": 1, "date": "2026-11-03", "amount_usd_cents": 105000,
         "category": "Housing", "type": "Expense", "description": "Rent"},
        {"id": 2, "date": "2026-11-08", "amount_usd_cents": 34550,
         "category": "Groceries", "type": "Expense", "description": "x"},
        {"id": 3, "date": "2026-11-10", "amount_usd_cents": 16223,
         "category": "Utilities", "type": "Expense", "description": "x"},
        {"id": 4, "date": "2026-11-14", "amount_usd_cents": 16000,
         "category": "Transport", "type": "Expense", "description": "x"},
        {"id": 5, "date": "2026-11-16", "amount_usd_cents": 31927,
         "category": "Subscriptions", "type": "Expense", "description": "x"},
        {"id": 6, "date": "2026-11-18", "amount_usd_cents": 9400,
         "category": "Personal", "type": "Expense", "description": "x"},
    ]


def test_seed_month_flags_rent_as_anomaly():
    out = analyze(_seed_like(), "2026-11", today=date(2026, 11, 15))
    assert [r["id"] for r in out["anomalies"]] == [1]


def test_anomaly_budget_rule():
    entries = [
        {"id": 1, "date": "2026-11-05", "amount_usd_cents": 25000,
         "category": "Food", "type": "Expense", "description": "x"},
        {"id": 2, "date": "2026-11-06", "amount_usd_cents": 24000,
         "category": "Food", "type": "Expense", "description": "x"},
    ]
    # 25,000 is not 2x the median (24,500) but is exactly 2x the $125 budget.
    out = analyze(entries, "2026-11", today=date(2026, 11, 15),
                  budgets={"Food": 12500})
    assert [r["id"] for r in out["anomalies"]] == [1]


def test_anomaly_never_flags_same_row_twice():
    out = analyze(_seed_like(), "2026-11", today=date(2026, 11, 15),
                  budgets={"Housing": 105000})
    ids = [r["id"] for r in out["anomalies"]]
    assert ids == sorted(set(ids)) == [1]


def test_anomaly_floor_still_applies():
    entries = [
        {"id": 1, "date": "2026-11-05", "amount_usd_cents": 4999,
         "category": "Food", "type": "Expense", "description": "x"},
        {"id": 2, "date": "2026-11-06", "amount_usd_cents": 100,
         "category": "Food", "type": "Expense", "description": "x"},
    ]
    out = analyze(entries, "2026-11", today=date(2026, 11, 15))
    assert out["anomalies"] == []


# ---------------------------------------------------------------- corrupt DB recovery

@pytest.mark.parametrize("garbage", [
    b"garbage" * 1000,
    bytes(range(256)) * 40,
    b"\x00" * 5000,
])
def test_corrupt_db_variants_recover(tmp_path, garbage):
    path = tmp_path / "bad.sqlite3"
    path.write_bytes(garbage)
    db = Database(path, month="2026-11")
    assert len(db.rows("transactions", "2026-11")) == 8
    assert list(tmp_path.glob("bad.sqlite3.corrupt-*"))
    # Recovery is logged next to the database.
    log = tmp_path / "budget.log"
    assert log.exists()
    assert "corrupt database recovered" in log.read_text()


def test_db_file_deleted_mid_run_recovers_without_crash(db_path):
    db = Database(db_path, month="2026-11")
    assert len(db.rows("transactions", "2026-11")) == 8
    os.remove(db_path)
    # No "no such table" crash: the schema is recreated on next connect.
    assert db.rows("transactions", "2026-11") == []
    # Re-opening re-seeds the fresh file.
    assert len(Database(db_path, month="2026-11").rows(
        "transactions", "2026-11")) == 8


def test_empty_sqlite_file_seeds(tmp_path):
    path = tmp_path / "empty.sqlite3"
    path.write_bytes(b"")
    db = Database(path, month="2026-11")
    assert len(db.rows("transactions", "2026-11")) == 8


# ---------------------------------------------------------------- logging

def test_log_exception_writes_budget_log(tmp_path):
    from src.applog import log_exception, log_path
    path = tmp_path / "budget.sqlite3"
    log_exception(ValueError("boom"), "round2 probe", path)
    content = log_path(path).read_text()
    assert "round2 probe" in content and "boom" in content


def test_logging_never_raises_on_unwritable_dir(tmp_path, monkeypatch):
    from src.applog import log_exception
    # Point the log at a path whose parent is a file, not a directory.
    blocker = tmp_path / "blocker"
    blocker.write_text("x")
    log_exception(ValueError("boom"), "probe", blocker / "budget.sqlite3")


# ---------------------------------------------------------------- CSV export

def test_csv_export_seed_month(db):
    text = db.export_transactions_csv("2026-11")
    assert text.startswith("\ufeffdate,amount_usd,currency,exchange_rate,"
                           "category,payment_method,type,description")
    rows = list(csv.DictReader(io.StringIO(text.lstrip("\ufeff"))))
    assert len(rows) == 8
    paycheck = next(r for r in rows if r["description"] == "Paycheck")
    assert paycheck["amount_usd"] == "3200.00"  # newest-first order varies
    total = sum(Decimal(r["amount_usd"]) for r in rows if r["type"] == "Income")
    assert total == Decimal("3550.00")
    assert sum(Decimal(r["amount_usd"]) for r in rows
               if r["type"] == "Expense") == Decimal("2131.00")


def test_csv_export_quoting(db):
    data = tx(desc='Café, "best" ☕\nsecond line')
    db.save("transactions", data)
    rows = list(csv.DictReader(
        io.StringIO(db.export_transactions_csv("2026-11").lstrip("\ufeff"))))
    match = [r for r in rows if "Café" in r["description"]]
    assert len(match) == 1
    assert match[0]["description"] == 'Café, "best" ☕\nsecond line'


def test_csv_export_empty_month(db):
    text = db.export_transactions_csv("2027-01")
    assert text.startswith("\ufeffdate,amount_usd")
    assert len(list(csv.DictReader(io.StringIO(text.lstrip("\ufeff"))))) == 0


# ---------------------------------------------------------------- challenge

def test_challenge_premarked_20_weeks(db):
    assert db.weeks() == set(range(1, 21))
    assert sum(db.weeks()) * 100 == 21000  # $210 saved of the $1,378 target


def test_challenge_reset_keeps_premark(db):
    db.reset("2026-11")
    assert db.weeks() == set(range(1, 21))


# ---------------------------------------------------------------- brutal fuzz: 5,000+ inputs

def test_brutal_fuzz_pure_functions():
    rng = random.Random(20261127)
    garbage = ["", " ", "bad", "2026-13", "2026-02-30", None, 0, -1, 1,
               10**18, -10**18, float("nan"), float("inf"), -float("inf"),
               1e308, Decimal("1.5"), "☕", "x" * 10000, b"bytes", [], {},
               True, "١٢٣", "1,000.50"]
    allowed = (ValueError, TypeError, KeyError, AttributeError, OverflowError,
               ZeroDivisionError, ArithmeticError)
    crashes = []
    for i in range(5000):
        kind = rng.randrange(6)
        try:
            if kind == 0:
                totals([{"id": 1, "date": rng.choice(garbage),
                         "amount_usd_cents": rng.choice(garbage),
                         "category": rng.choice(garbage),
                         "type": rng.choice(["Income", "Expense", None, ""]) }])
            elif kind == 1:
                categories([{"id": 1, "date": "2026-11-01",
                             "amount_usd_cents": rng.choice(garbage),
                             "category": rng.choice(garbage),
                             "type": rng.choice(["Income", "Expense", None])}])
            elif kind == 2:
                month_shift(rng.choice(garbage), rng.choice(garbage))
            elif kind == 3:
                cents_from(rng.choice(garbage), rng.choice(garbage))
            elif kind == 4:
                display_value(rng.choice(garbage), rng.choice(garbage))
            else:
                translate(rng.choice(list(LANGUAGES) + ["xx", None, 1]),
                          rng.choice(garbage))
        except allowed:
            pass
        except Exception as exc:  # noqa: BLE001
            crashes.append((i, kind, type(exc).__name__, repr(exc)[:120]))
    assert not crashes, f"unexpected crashes: {crashes[:5]}"


def test_brutal_fuzz_database_save(db):
    rng = random.Random(99)
    garbage = ["", " ", "bad", "2026-13-01", "2026-02-30", None, 0, -1,
               10**12, float("nan"), float("inf"), "☕" * 1000, [], {},
               True, Decimal("1.5"), "USD", "USDD", "xx"]
    allowed = (ValueError, TypeError, KeyError, sqlite3.IntegrityError,
               sqlite3.InterfaceError, sqlite3.ProgrammingError,
               sqlite3.OperationalError, OverflowError, ArithmeticError)
    crashes = []
    for i in range(1000):
        data = tx()
        data[rng.choice(list(data))] = rng.choice(garbage)
        try:
            db.save("transactions", data)
        except allowed:
            pass
        except Exception as exc:  # noqa: BLE001
            crashes.append((i, type(exc).__name__, repr(exc)[:120]))
    assert not crashes, f"unexpected crashes: {crashes[:5]}"


# ---------------------------------------------------------------- stress

def test_stress_10000_transactions(db):
    rows = [
        ("2026-11-%02d" % (i % 28 + 1), 100, "USD", 1.0, "Groceries",
         "Card", "Expense", f"Bulk {i}")
        for i in range(10000)
    ]
    start = time.monotonic()
    with db.connect() as conn:
        Database.insert(conn, "transactions", rows)
    assert time.monotonic() - start < 10, "10k inserts too slow"
    start = time.monotonic()
    income, expenses, net = totals(db.rows("transactions", "2026-11"))
    assert time.monotonic() - start < 5, "totals over 10k rows too slow"
    assert expenses == 213100 + 10000 * 100
    assert income == 355000


def test_stress_1000_subscriptions(db):
    with db.connect() as conn:
        Database.insert(conn, "subscriptions",
                        [(f"Sub {i}", 100, 1) for i in range(1000)])
    assert len(db.rows("subscriptions")) == 1006  # 6 seeded + 1000


def test_stress_100_concurrent_writers(db):
    errors = []

    def worker(n):
        try:
            for i in range(5):
                save_with_busy_retry(db, "transactions", tx(desc=f"T{n}-{i}"))
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)

    threads = [threading.Thread(target=worker, args=(n,)) for n in range(100)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=60)
    assert not errors, f"writer errors: {errors[:3]}"
    assert len(db.rows("transactions", "2026-11")) == 8 + 500


def test_stress_10000_rate_conversions():
    start = time.monotonic()
    for i in range(10000):
        cents_from(Decimal("123.45"), FIXED["PKR"])
        display_value(4500, FIXED["PKR"])
    assert time.monotonic() - start < 5, "10k conversions too slow"


def test_rapid_settings_switching(db):
    from src.rates import Rates
    rates = Rates(db)
    for i in range(200):
        lang = list(LANGUAGES)[i % len(LANGUAGES)]
        currency = list(FIXED)[i % len(FIXED)]
        db.set_setting("language", lang)
        db.set_setting("currency", currency)
        assert rates.quote(currency)["rate"] == FIXED[currency]
    assert db.setting("language") in LANGUAGES
    assert db.setting("currency") in FIXED
