"""Round 3 tests: the most brutal round yet — 100k-input fuzz, property
checks, DB op sequences, storage abuse, 200-thread concurrency,
two processes, UI sweep, 100k-row performance, and a test for every
flaw found in round 3 (R3-1 .. R3-16).

Run: /tmp/flet-venv/bin/python -m pytest tests/test_round3.py -q
"""

import csv
import io
import json
import os
import random
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
from datetime import date
from decimal import Decimal
from pathlib import Path
from unittest import mock

import pytest

from conftest import FakePage, save_with_busy_retry, tx
from src.analytics import analyze, categories, month_shift, totals
from src.app import Planner
from src.database import Database
from src.i18n import LANGUAGES, translate
from src.rates import FIXED, Rates, cents_from, display_value
from test_ui_dialogs import Ev, find_button, label_of

import flet as ft


@pytest.fixture()
def rates(db):
    return Rates(db)


# ---------------------------------------------------------------- R3-1/R3-2: rates

def test_quote_huge_timestamp_falls_back(db):
    rates = Rates(db)
    for bad in (10**18, -10**18, 4102444801, float("nan")):
        db.set_setting("exchange_rates",
                       {"updated": bad, "outcome": "success",
                        "quotes": {"EUR": {"rate": 0.9, "source": "X",
                                           "updated": bad}}})
        quote = rates.quote("EUR")  # used to raise OSError / overflow
        assert quote["rate"] == FIXED["EUR"]
        assert quote["live"] is False
        assert quote["time"] is None


def test_quote_retry_is_clamped(db):
    rates = Rates(db)
    db.set_setting("exchange_rates",
                   {"attempt": 10**18, "outcome": "failed", "quotes": {}})
    assert rates.quote("EUR")["retry"] == 3600
    db.set_setting("exchange_rates",
                   {"attempt": float("nan"), "outcome": "failed",
                    "quotes": {}})
    assert 0 <= rates.quote("EUR")["retry"] <= 3600


def test_settings_renders_with_huge_retry(db):
    db.set_setting("exchange_rates",
                   {"attempt": 10**18, "outcome": "failed", "quotes": {}})
    app = Planner(FakePage(), db)
    app.active = "settings"
    app.render()  # used to raise OverflowError in timedelta(seconds=retry)


def test_quote_boundary_timestamp_is_valid(db):
    rates = Rates(db)
    db.set_setting("exchange_rates",
                   {"updated": 4102444800, "outcome": "success",
                    "quotes": {"EUR": {"rate": 0.9, "source": "X",
                                       "updated": 4102444800}}})
    assert rates.quote("EUR")["live"] is True


# ---------------------------------------------------------------- R3-3: storage abuse

def test_database_path_is_directory_raises_and_is_untouched(tmp_path):
    target = tmp_path / "adir"
    target.mkdir()
    with pytest.raises(sqlite3.OperationalError):
        Database(target, month="2026-11")
    assert target.is_dir()
    assert not list(tmp_path.glob("*.corrupt-*"))
    assert (tmp_path / "budget.log").exists()  # failure is logged


def test_database_parent_is_a_file_raises(tmp_path):
    blocker = tmp_path / "blocker"
    blocker.write_text("x")
    with pytest.raises(FileExistsError):
        Database(blocker / "x.sqlite3", month="2026-11")


def test_database_dev_null_symlink_raises(tmp_path):
    if sys.platform == "win32":
        pytest.skip(
            "no /dev/null on Windows: symlink targets and device "
            "files differ, and symlink creation needs privileges"
        )
    link = tmp_path / "null.sqlite3"
    os.symlink("/dev/null", link)
    with pytest.raises(sqlite3.OperationalError):
        Database(link, month="2026-11")


def test_locked_db_init_does_not_move_the_file(tmp_path):
    """A locked database is NOT corrupt: initialising must not back
    it up (move it aside) and re-seed — the old code did exactly
    that, because OperationalError is a subclass of DatabaseError."""
    path = tmp_path / "locked.sqlite3"
    path.write_bytes(b"")
    locker = sqlite3.connect(path)
    locker.execute("BEGIN IMMEDIATE")
    try:
        with pytest.raises(sqlite3.OperationalError):
            Database(path, month="2026-11")
    finally:
        locker.rollback()
        locker.close()
    assert path.exists() and path.stat().st_size == 0
    assert not list(tmp_path.glob("*.corrupt-*"))


def test_disk_full_init_fails_cleanly(tmp_path):
    """Creating the database under a tiny file-size limit must fail
    with a sqlite error (not hang, not half-seed). Skipped where
    ulimit is not enforced, and on Windows: RLIMIT_FSIZE/ulimit is
    POSIX-only (there is no per-process file-size limit on Windows),
    and the bash quoting of Windows paths mangles the backslashes, so
    a real disk-full during init cannot be simulated there."""
    if sys.platform == "win32":
        pytest.skip(
            "ulimit/RLIMIT_FSIZE is POSIX-only; no equivalent "
            "per-process file-size limit exists on Windows"
        )
    script = (
        "import sys; sys.path.insert(0, "
        f"{str(Path(__file__).resolve().parents[1])!r});"
        "from src.database import Database;"
        f"Database({str(tmp_path / 'full.sqlite3')!r}, month='2026-11')"
    )
    proc = subprocess.run(
        ["bash", "-c", f"ulimit -f 8; {sys.executable} -c {script!r}"],
        capture_output=True, text=True, timeout=120)
    if proc.returncode == 0:
        pytest.skip("ulimit -f is not enforced in this environment")
    assert "OperationalError" in proc.stderr or "disk I/O error" in proc.stderr


# ---------------------------------------------------------------- R3-4: corrupt rows

def _corrupt(db_path, sql):
    conn = sqlite3.connect(db_path)
    conn.execute(sql)
    conn.commit()
    conn.close()


def test_corrupt_rows_are_skipped_not_crash(db, db_path):
    _corrupt(db_path, "UPDATE transactions SET amount_usd_cents='abc' WHERE id=1")
    _corrupt(db_path, "UPDATE transactions SET amount_usd_cents=10.5 WHERE id=2")
    _corrupt(db_path, "UPDATE transactions SET date='not-a-date' WHERE id=3")
    _corrupt(db_path, "UPDATE transactions SET exchange_rate='abc' WHERE id=4")
    _corrupt(db_path, "UPDATE transactions SET amount_usd_cents=10.0 WHERE id=5")
    rows = db.rows("transactions", "2026-11")
    ids = {r["id"] for r in rows}
    assert 1 not in ids and 2 not in ids and 3 not in ids and 4 not in ids
    assert 5 in ids and rows[[r["id"] for r in rows].index(5)][
        "amount_usd_cents"] == 10  # integral float coerced
    # The dashboard and the CSV export survive the corrupt rows.
    app = Planner(FakePage(), db)
    app.dashboard()
    text = db.export_transactions_csv("2026-11")
    assert len(list(csv.DictReader(io.StringIO(text.lstrip("\ufeff"))))) == len(rows)
    assert "skipping corrupt" in (db_path.parent / "budget.log").read_text()


def test_rows_coerce_digit_string_amount(db, db_path):
    _corrupt(db_path, "UPDATE transactions SET amount_usd_cents='123' WHERE id=1")
    row = next(r for r in db.rows("transactions", "2026-11") if r["id"] == 1)
    assert row["amount_usd_cents"] == 123
    assert isinstance(row["amount_usd_cents"], int)


# ---------------------------------------------------------------- R3-5: money formatting

def test_money_huge_value_does_not_crash(planner):
    app, _ = planner
    assert isinstance(app.money(10**100), str)
    assert isinstance(app.money(-10**100), str)
    assert isinstance(app.money_original(Decimal("1E+100"), "USD"), str)
    assert isinstance(app.money_original(Decimal("1E+100"), "PKR"), str)


def test_food_screen_with_max_int_costs(planner):
    app, _ = planner
    app.db.save("groceries", {"month": "2026-11", "name": "Gold",
                              "amount": 2**63 - 1, "qty": 2**63 - 1,
                              "bought": 0})
    app.active = "food"
    app.render()  # qty x unit price overflows Babel's 28-digit context


# ---------------------------------------------------------------- R3-6: int64 overflow

def test_save_huge_amount_rejected(db):
    for bad in (2**63, 10**100, -(2**63) - 1):
        with pytest.raises(ValueError):
            db.save("transactions", tx(amount=bad, desc="huge"))


def test_change_balance_rejects_float_and_huge(db):
    ident = db.rows("goals")[0]["id"]
    for bad in (10.5, 2**63, float("inf"), True):
        with pytest.raises(ValueError):
            db.change_balance("goals", ident, bad)


def test_editor_huge_qty_shows_error_not_crash(db):
    page = FakePage()
    app = Planner(page, db)
    app.editor("groceries", "Grocery item",
               [("name", "Item"), ("qty", "Quantity"), ("amount", "Unit cost")],
               None, {"qty": 1, "month": "2026-11", "bought": 0})
    dialog = page.dialogs[-1]
    inputs = [c for c in dialog.content.content.controls if hasattr(c, "value")]
    for control, value in zip(inputs, ["Rice", "99999999999999999999", "100"]):
        control.value = value
    find_button(dialog, "Save")(Ev())  # used to raise OverflowError
    assert not [r for r in db.rows("groceries", "2026-11")
                if r["name"] == "Rice"]


# ---------------------------------------------------------------- R3-7: month bounds

@pytest.mark.parametrize("month,offset", [
    ("9999-12", 1), ("9999-12", 0), ("1000-01", -1), ("2026-11", 10**18),
    ("2026-11", -10**18), ("0999-12", 0),
])
def test_month_shift_out_of_range_raises(month, offset):
    with pytest.raises(ValueError):
        month_shift(month, offset)


def test_analyze_rejects_year_9999():
    with pytest.raises(ValueError):
        analyze([], "9999-12")


def test_shift_at_bounds_stays_put(planner):
    app, _ = planner
    app.month = "9998-12"
    app.shift(1)
    assert app.month == "9998-12"
    app.month = "1000-01"
    app.shift(-1)
    assert app.month == "1000-01"


# ---------------------------------------------------------------- R3-10: save() validation

def test_save_rejects_bad_month(db):
    for bad in ("bad", "2026-13", "2026-00", "0999-11", "9999-11"):
        with pytest.raises(ValueError):
            db.save("budgets", {"month": bad, "name": "X", "amount": 100})
        with pytest.raises(ValueError):
            db.save("groceries", {"month": bad, "name": "X", "amount": 100,
                                  "qty": 1, "bought": 0})


def test_save_rejects_blank_name_and_payment_method(db):
    with pytest.raises(ValueError):
        db.save("bills", {"name": "", "amount": 100, "day": 5})
    with pytest.raises(ValueError):
        db.save("bills", {"name": "   ", "amount": 100, "day": 5})
    with pytest.raises(ValueError):
        db.save("transactions", tx(method=""))


def test_save_rejects_bad_meal_slot(db):
    with pytest.raises(ValueError):
        db.save("meals", {"date": "2026-11-05", "name": "X", "slot": "Brunch"})
    db.save("meals", {"date": "2026-11-05", "name": "X", "slot": "Snack"})


def test_save_rejects_absurd_rate_and_original(db):
    with pytest.raises(ValueError):
        db.save("transactions", tx(rate=1e308, desc="huge-rate"))
    with pytest.raises(ValueError):
        db.save("transactions", tx(rate=1e7 + 1, desc="huge-rate"))
    data = tx(desc="huge-orig")
    data["amount_original"] = 1e308
    with pytest.raises(ValueError):
        db.save("transactions", data)
    data["amount_original"] = 10**12
    db.save("transactions", data)  # boundary is accepted


# ---------------------------------------------------------------- R3-11: handlers under lock

def _lock(db_path):
    locker = sqlite3.connect(db_path)
    locker.execute("BEGIN IMMEDIATE")
    locker.execute("INSERT INTO preferences VALUES ('lock', '1')")
    return locker


def test_confirm_delete_under_lock_does_not_crash(db, db_path):
    page = FakePage()
    app = Planner(page, db)
    locker = _lock(db_path)
    try:
        row = db.rows("transactions", "2026-11")[0]
        app.confirm("Delete this entry?",
                    lambda: db.delete("transactions", row["id"]))
        dialog = page.dialogs[-1]
        for action in dialog.actions:
            if label_of(action) == "Delete":
                action.on_click(Ev())  # used to raise OperationalError
    finally:
        locker.rollback()
        locker.close()
    assert any(r["id"] == row["id"]
               for r in db.rows("transactions", "2026-11"))


def test_toggles_under_lock_do_not_crash(db, db_path):
    """The bill / challenge / grocery toggles are UI handlers: under
    a locked database they must log and stay put, not raise into the
    Flet event loop (R3-11)."""
    page = FakePage()
    app = Planner(page, db)
    locker = _lock(db_path)
    try:
        # Bills: drive the real "Mark paid" button.
        app.active = "bills"
        app.render()
        buttons = _find_controls(
            page.controls[0], lambda c: isinstance(c, ft.TextButton)
            and label_of(c) in ("Mark paid", "Mark unpaid"))
        assert buttons
        buttons[0].on_click(Ev())
        # Challenge: drive a real week checkbox on the goals screen.
        app.active = "goals"
        app.render()
        boxes = _find_controls(
            page.controls[0], lambda c: isinstance(c, ft.Checkbox))
        assert boxes
        boxes[0].on_change(Ev())
        # Grocery: drive the real "Purchased" checkbox.
        app.active = "food"
        app.render()
        bought = _find_controls(
            page.controls[0], lambda c: isinstance(c, ft.Checkbox)
            and getattr(c, "label", "") == "Purchased")
        assert bought
        bought[0].on_change(Ev())
    finally:
        locker.rollback()
        locker.close()


def test_refresh_under_lock_does_not_raise(db, db_path):
    from src.rates import Rates
    locker = _lock(db_path)
    try:
        Rates(db).refresh()  # must return, not raise into the task
    finally:
        locker.rollback()
        locker.close()


# ---------------------------------------------------------------- R3-12: reset

def test_reset_bad_month_rejected(db):
    for bad in ("bad", "2026-13", "0999-11"):
        with pytest.raises(ValueError):
            db.reset(bad)


# ---------------------------------------------------------------- R3-13: analytics performance

def test_analytics_10k_single_category_is_fast(db):
    rows = [
        ("2026-11-%02d" % (i % 28 + 1), 100 if i else 500000, "USD", 1.0,
         "Groceries", "Card", "Expense", f"Bulk {i}")
        for i in range(10000)
    ]
    with db.connect() as conn:
        Database.insert(conn, "transactions", rows)
    start = time.monotonic()
    out = analyze(db.rows("transactions"), "2026-11", today=date(2026, 11, 15))
    elapsed = time.monotonic() - start
    assert elapsed < 2, f"analyze took {elapsed:.2f}s (was ~11s, O(n^2))"
    assert any(r["amount_usd_cents"] == 500000 for r in out["anomalies"])


def test_peer_median_matches_brute_force():
    """The O(n log n) peer-median rule must flag exactly what the old
    O(n^2) rule flagged, on random small sets."""
    from statistics import median
    rng = random.Random(7)
    for _ in range(300):
        entries = []
        for i in range(rng.randint(0, 8)):
            entries.append({
                "id": i, "date": "2026-11-05",
                "amount_usd_cents": rng.choice([100, 500, 1000, 5000, 20000,
                                                100000, 300000]),
                "category": rng.choice(["A", "B"]),
                "type": "Expense", "description": "x"})
        got = {r["id"] for r in analyze(
            entries, "2026-11", today=date(2026, 11, 15))["anomalies"]}
        # brute-force reference: rule 1 (peers) + rule 2 (all-median)
        all_sorted = sorted(e["amount_usd_cents"] for e in entries)
        all_median = median(all_sorted) if all_sorted else 0
        want = set()
        for row in entries:
            peers = [e["amount_usd_cents"] for e in entries
                     if e["category"] == row["category"]
                     and e["id"] != row["id"]]
            rule1 = (len(peers) >= 2
                     and row["amount_usd_cents"] >= max(5000, 2 * median(peers)))
            rule2 = row["amount_usd_cents"] >= max(5000, 2 * all_median)
            if rule1 or rule2:
                want.add(row["id"])
        assert got == want, f"mismatch on {entries}: got {got}, want {want}"


# ---------------------------------------------------------------- R3-15: pagination

def _find_controls(root, predicate, found=None):
    found = [] if found is None else found
    if predicate(root):
        found.append(root)
    for attr in ("controls", "content"):
        child = getattr(root, attr, None)
        if isinstance(child, (list, tuple)):
            for item in child:
                _find_controls(item, predicate, found)
        elif child is not None:
            _find_controls(child, predicate, found)
    return found


def test_transactions_paginates_10k_rows(db):
    rows = [
        ("2026-11-%02d" % (i % 28 + 1), 100, "USD", 1.0, "Groceries",
         "Card", "Expense", f"Bulk {i}")
        for i in range(10000)
    ]
    with db.connect() as conn:
        Database.insert(conn, "transactions", rows)
    page = FakePage()
    app = Planner(page, db)
    app.active = "transactions"
    start = time.monotonic()
    app.render()
    assert time.monotonic() - start < 2, "10k-row render still slow"
    root = page.controls[0]
    more = _find_controls(
        root, lambda c: isinstance(c, ft.TextButton)
        and label_of(c) == "Show more")
    assert more, "no 'Show more' button with 10,008 rows"
    count_texts = _find_controls(
        root, lambda c: isinstance(c, ft.Text)
        and isinstance(getattr(c, "value", None), str)
        and " of " in c.value and "transactions" in c.value)
    assert count_texts and count_texts[0].value.startswith("200 of ")
    more[0].on_click(Ev())
    count_texts = _find_controls(
        root, lambda c: isinstance(c, ft.Text)
        and isinstance(getattr(c, "value", None), str)
        and " of " in c.value and "transactions" in c.value)
    assert count_texts[0].value.startswith("400 of ")


# ---------------------------------------------------------------- R3-16: rates fetch bounds

def test_refresh_dribble_times_out(db, rates):
    """A server that dribbles one byte every few seconds must not
    hang refresh(): the 15 s overall deadline raises Timeout and the
    source is abandoned."""
    calls = {"n": 0}

    class Slow:
        def raise_for_status(self):
            pass

        def iter_content(self, chunk_size=65536):
            calls["n"] += 1
            yield b'{"result": "success", "base_code": "USD", "rates": {}}'
            # never yields again; the deadline check fires on next read

    times = [100000.0, 100000.0]

    def fake_time():
        times.append(times[-1] + 20.0)
        return times[-2]

    with mock.patch("src.rates.requests.get", return_value=Slow()), \
            mock.patch("src.rates.time", fake_time):
        rates.refresh()
    assert rates.quote("EUR")["live"] is False


def test_refresh_huge_payload_rejected(db, rates):
    class Huge:
        def raise_for_status(self):
            pass

        def iter_content(self, chunk_size=65536):
            yield b"x" * (2 * 1024 * 1024)

    with mock.patch("src.rates.requests.get", return_value=Huge()):
        rates.refresh()
    assert rates.quote("EUR")["live"] is False


# ---------------------------------------------------------------- 100k-input fuzz

def test_fuzz_100k_pure_functions():
    rng = random.Random(20261127)
    atoms = [
        "", " ", "bad", "2026-13", "2026-02-30", "2026-11-01", "2026-11",
        "0000-00", "9999-99", "9999-12-31", "0000-00-00", None, 0, -1, 1, 2,
        10**18, -10**18, 10**100, -10**100, float("nan"), float("inf"),
        -float("inf"), -0.0, 1e308, 1e-308, 1e21, Decimal("1.5"),
        Decimal("NaN"), Decimal("Infinity"), "☕", "👨‍👩‍👧‍👦",
        "x" * 10000, "x" * 1000000, b"bytes", b"\x00\xff", [], [1], {},
        {"a": 1}, {1, 2}, True, False, "١٢٣", "1,000.50", "{days}", "{0}",
        "{first}", "<script>alert(1)</script>", "'; DROP TABLE transactions; --",
        "%s %d {}", "{__class__}", "１２３", "\u202eRTL override", "\x00",
        "2026-11-31", "2026-04-31", "10000-01", "999-01", "2026-1",
        "USD", "USDD", "xx", "Income", "Expense", "income", "EXPENSE",
    ]
    allowed = (ValueError, TypeError, KeyError, AttributeError, OverflowError,
               ZeroDivisionError, ArithmeticError, IndexError)

    def row(**kw):
        base = {"id": 1, "date": "2026-11-05", "amount_usd_cents": 1000,
                "category": "Food", "type": "Expense", "description": "x"}
        base.update(kw)
        return base

    crashes = []
    for i in range(100000):
        kind = rng.randrange(11)
        a, b = rng.choice(atoms), rng.choice(atoms)
        try:
            if kind == 0:
                totals([row(amount_usd_cents=a, type=b)])
            elif kind == 1:
                categories([row(amount_usd_cents=a, category=b)])
            elif kind == 2:
                month_shift(a, b)
            elif kind == 3:
                cents_from(a, b)
            elif kind == 4:
                display_value(a, b)
            elif kind == 5:
                translate(rng.choice(list(LANGUAGES) + ["xx", None, 1, "en"]), a)
            elif kind == 6:
                from src.analytics import due_date
                due_date(a, b)
            elif kind == 7:
                analyze([row(amount_usd_cents=a)], b, today=date(2026, 11, 15))
            elif kind == 8:
                from src.analytics import bill_alerts
                bill_alerts([{"id": 1, "name": "Rent", "amount": a, "day": b}],
                            set(), today=date(2026, 11, 15))
            elif kind == 9:
                translate("en", a, days=1, first="$1", second="$2",
                          time="10:00", week=3, item="x", currency="USD",
                          source="s", total="$5", shown=1, all=2, net="$3")
            else:
                analyze([row(amount_usd_cents=a),
                         row(id=2, amount_usd_cents=b)],
                        "2026-11", today=date(2026, 11, 15))
        except allowed:
            pass
        except Exception as exc:  # noqa: BLE001
            crashes.append((i, kind, type(exc).__name__, repr(exc)[:120]))
            if len(crashes) >= 5:
                break
    assert not crashes, f"unexpected crashes: {crashes}"


# ---------------------------------------------------------------- property checks

def test_property_totals_equal_sum_of_parts():
    rng = random.Random(11)
    for _ in range(200):
        entries = [{"id": i, "date": "2026-11-05",
                    "amount_usd_cents": rng.randint(0, 10**6),
                    "category": "X",
                    "type": rng.choice(["Income", "Expense"]),
                    "description": "p"} for i in range(rng.randint(0, 50))]
        inc, exp, net = totals(entries)
        assert inc == sum(e["amount_usd_cents"] for e in entries
                          if e["type"] == "Income")
        assert exp == sum(e["amount_usd_cents"] for e in entries
                          if e["type"] == "Expense")
        assert net == inc - exp


def test_property_currency_round_trip_within_one_cent():
    rng = random.Random(12)
    worst = 0
    for _ in range(5000):
        rate = FIXED[rng.choice(list(FIXED))] * rng.uniform(0.5, 2.0)
        cents = rng.randint(0, 10**8)
        back = cents_from(display_value(cents, rate), rate)
        worst = max(worst, abs(back - cents))
    assert worst <= 1, f"round-trip error {worst} cents"


def test_property_month_shift_reversible_in_range():
    rng = random.Random(13)
    checked = 0
    for _ in range(5000):
        month = f"{rng.randint(1000, 9998)}-{rng.randint(1, 12):02d}"
        offset = rng.randint(-120, 120)
        try:
            shifted = month_shift(month, offset)
        except ValueError:
            continue  # out-of-range shift: correctly rejected
        assert month_shift(shifted, -offset) == month
        checked += 1
    assert checked > 4000


def test_property_csv_round_trip_preserves_totals(db):
    text = db.export_transactions_csv("2026-11")
    rows = list(csv.DictReader(io.StringIO(text.lstrip("\ufeff"))))
    assert sum(Decimal(r["amount_usd"]) for r in rows
               if r["type"] == "Income") == Decimal("3550.00")
    assert sum(Decimal(r["amount_usd"]) for r in rows
               if r["type"] == "Expense") == Decimal("2131.00")


def test_property_anomaly_flags_dominant_expense():
    entries = [{"id": i, "date": "2026-11-05", "amount_usd_cents": amount,
                "category": f"C{i}", "type": "Expense", "description": "x"}
               for i, amount in enumerate([100, 200, 150, 500000, 120])]
    out = analyze(entries, "2026-11", today=date(2026, 11, 15))
    assert [r["amount_usd_cents"] for r in out["anomalies"]] == [500000]


# ---------------------------------------------------------------- op sequences

def test_random_op_sequence_stays_consistent(db):
    rng = random.Random(4242)
    for i in range(2000):
        op = rng.randrange(6)
        if op == 0:
            db.save("transactions", tx(
                date=f"2026-11-{rng.randint(1, 28):02d}",
                amount=rng.randint(0, 10**6),
                kind=rng.choice(["Income", "Expense"]), desc=f"op{i}"))
        elif op == 1:
            # Only (field, value) pairs that are genuinely invalid:
            # "bad" is a legal category and a legal (if unknown)
            # 3-letter currency, so those must not be used here.
            field, value = rng.choice([
                ("date", "2026-13-01"), ("date", None), ("date", []),
                ("amount_usd_cents", -1), ("amount_usd_cents", 10**100),
                ("amount_usd_cents", None), ("amount_usd_cents", "bad"),
                ("currency", "USDD"), ("currency", None),
                ("exchange_rate", -1), ("exchange_rate", 0),
                ("exchange_rate", "bad"), ("exchange_rate", float("nan")),
                ("type", "bad"), ("description", ""),
                ("description", "   "), ("category", []),
                ("category", None), ("payment_method", ""),
                ("payment_method", None),
            ])
            with db.connect() as conn:
                before = conn.execute(
                    "SELECT COUNT(*) FROM transactions").fetchone()[0]
            data = tx()
            data[field] = value
            try:
                db.save("transactions", data)
            except Exception:
                pass
            with db.connect() as conn:
                after = conn.execute(
                    "SELECT COUNT(*) FROM transactions").fetchone()[0]
            assert after == before, f"invalid insert changed count at op {i}"
        elif op == 2:
            rows = db.rows("transactions", "2026-11")
            if rows:
                row = rng.choice(rows)
                db.save("transactions", tx(date="2026-11-10",
                                           amount=rng.randint(0, 10**5),
                                           kind="Expense", desc=f"upd{i}"),
                        row["id"])
        elif op == 3:
            rows = db.rows("transactions", "2026-11")
            if rows:
                db.delete("transactions", rng.choice(rows)["id"])
        elif op == 4:
            db.reset("2026-11")
        else:
            rows = db.rows("transactions", "2026-11")
            inc, exp, net = totals(rows)
            assert inc - exp == net
            assert inc == sum(r["amount_usd_cents"] for r in rows
                              if r["type"] == "Income")
    rows = db.rows("transactions", "2026-11")
    inc, exp, net = totals(rows)
    assert inc - exp == net


# ---------------------------------------------------------------- concurrency

def test_200_threads_mixed_reads_and_writes(db):
    errors = []

    def worker(n):
        try:
            for i in range(10):
                if i % 2:
                    save_with_busy_retry(db, "transactions", tx(desc=f"T{n}-{i}"))
                else:
                    totals(db.rows("transactions", "2026-11"))
                    db.paid()
        except Exception as exc:  # noqa: BLE001
            errors.append(exc)

    threads = [threading.Thread(target=worker, args=(n,)) for n in range(200)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=120)
    assert not errors, f"thread errors: {errors[:3]}"
    assert len(db.rows("transactions", "2026-11")) == 8 + 1000


def test_two_processes_do_not_lose_writes(tmp_path):
    path = tmp_path / "proc.sqlite3"
    Database(path, month="2026-11")
    root = str(Path(__file__).resolve().parents[1])
    script = (
        "import sys; sys.path.insert(0, " + repr(root) + ");"
        "from src.database import Database;"
        "from src.rates import FIXED;"
        "db = Database(" + repr(str(path)) + ", month='2026-11');"
        "d = {'date': '2026-11-05', 'amount_usd_cents': 100, 'currency': 'USD',"
        " 'exchange_rate': 1.0, 'category': 'X', 'payment_method': 'Card',"
        " 'type': 'Expense', 'description': 'p'};"
        "[db.save('transactions', dict(d, description=f'p{i}'))"
        " for i in range(20)];"
        "print(len(db.rows('transactions', '2026-11')))"
    )
    results = [subprocess.run([sys.executable, "-c", script], capture_output=True,
                              text=True, timeout=120) for _ in range(2)]
    assert all(p.returncode == 0 for p in results), [p.stderr[-300:] for p in results]
    assert len(Database(path, month="2026-11").rows(
        "transactions", "2026-11")) == 8 + 40


# ---------------------------------------------------------------- UI sweep

def test_ui_sweep_languages_currencies_screens(db):
    page = FakePage()
    app = Planner(page, db)
    routes = ["dashboard", "transactions", "budgets", "bills", "subscriptions",
              "paychecks", "debts", "goals", "accounts", "food", "analytics",
              "settings"]
    for lang in LANGUAGES:
        app.language = lang
        for currency in FIXED:
            app.currency = currency
            app.quote = app.rates.quote(currency)
            app.active = "dashboard"
            app.render()
    for route in routes:
        for lang, currency in (("en", "USD"), ("ar", "PKR"), ("ur", "JPY")):
            app.language, app.currency = lang, currency
            app.quote = app.rates.quote(currency)
            app.active = route
            app.render()
    for month in [f"2026-{m:02d}" for m in range(1, 13)] + ["1000-01", "9998-12"]:
        app.month = month
        app.active = "analytics"
        app.render()


def test_xss_string_renders_as_text(db):
    db.save("transactions", tx(desc="<script>alert(1)</script>", amount=100))
    app = Planner(FakePage(), db)
    row = next(r for r in db.rows("transactions", "2026-11")
               if "alert(1)" in r["description"])
    control = app.transaction_row(row)
    titles = _find_controls(
        control, lambda c: isinstance(c, ft.Text)
        and getattr(c, "value", None) == "<script>alert(1)</script>")
    assert titles and isinstance(titles[0], ft.Text)
    assert db.export_transactions_csv("2026-11").count("alert(1)") == 1


# ---------------------------------------------------------------- performance: 100k rows

def test_performance_100k_transactions(db):
    rows = [
        ("2026-11-%02d" % (i % 28 + 1), 100, "USD", 1.0, "Groceries",
         "Card", "Expense", f"Bulk {i}")
        for i in range(100000)
    ]
    start = time.monotonic()
    with db.connect() as conn:
        Database.insert(conn, "transactions", rows)
    assert time.monotonic() - start < 10, "100k inserts too slow"
    start = time.monotonic()
    fetched = db.rows("transactions", "2026-11")
    income, expenses, net = totals(fetched)
    assert time.monotonic() - start < 5, "100k fetch+totals too slow"
    assert (income, expenses) == (355000, 213100 + 100000 * 100)
    start = time.monotonic()
    text = db.export_transactions_csv("2026-11")
    assert time.monotonic() - start < 10, "100k CSV too slow"
    assert len(text) > 5_000_000
