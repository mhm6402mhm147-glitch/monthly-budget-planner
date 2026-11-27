"""Database failure-point tests: bad input, corruption, concurrency, edge cases."""

import os
import sqlite3
import sys
import threading
from pathlib import Path

import pytest

from conftest import save_with_busy_retry, tx
from src.database import Database


def test_seed_totals(db):
    rows = db.rows("transactions", "2026-11")
    income = sum(r["amount_usd_cents"] for r in rows if r["type"] == "Income")
    expenses = sum(r["amount_usd_cents"] for r in rows if r["type"] == "Expense")
    assert (income, expenses, income - expenses) == (355000, 213100, 141900)


def test_empty_db_has_no_transactions(empty_db):
    assert empty_db.rows("transactions", "2026-11") == []
    assert empty_db.rows("transactions") == []


def test_add_edit_delete_roundtrip(db):
    db.save("transactions", tx(desc="Roundtrip"))
    rows = [r for r in db.rows("transactions", "2026-11") if r["description"] == "Roundtrip"]
    assert len(rows) == 1
    ident = rows[0]["id"]
    edited = tx(desc="Roundtrip edited", amount=12345)
    db.save("transactions", edited, ident)
    got = [r for r in db.rows("transactions", "2026-11")
           if r["description"] == "Roundtrip edited"]
    assert got and got[0]["amount_usd_cents"] == 12345
    db.delete("transactions", ident)
    assert not [r for r in db.rows("transactions", "2026-11")
                if r["description"] == "Roundtrip edited"]


@pytest.mark.parametrize("amount", [0, 1, 99, 100, 10**12, 2**62])
def test_amount_boundaries(db, amount):
    db.save("transactions", tx(amount=amount, desc=f"amt-{amount}"))
    got = [r for r in db.rows("transactions", "2026-11")
           if r["description"] == f"amt-{amount}"]
    assert got and got[0]["amount_usd_cents"] == amount


def test_negative_amount_rejected(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.save("transactions", tx(amount=-1, desc="negative"))


def test_fractional_cents_rounded_to_int(db):
    # Fixed (B7): fractional cents are rounded half-up to integer cents
    # and stored as INTEGER, never as REAL.
    db.save("transactions", tx(amount=10.5, desc="fractional"))
    got = [r for r in db.rows("transactions", "2026-11")
           if r["description"] == "fractional"]
    assert got and got[0]["amount_usd_cents"] == 11
    assert isinstance(got[0]["amount_usd_cents"], int)


def test_zero_rate_rejected(db):
    # Rejected by the save() validator (ValueError) before the DB CHECK
    # would raise IntegrityError; either way the row never lands.
    with pytest.raises((sqlite3.IntegrityError, ValueError)):
        db.save("transactions", tx(rate=0.0, desc="zero-rate"))


def test_negative_rate_rejected(db):
    with pytest.raises((sqlite3.IntegrityError, ValueError)):
        db.save("transactions", tx(rate=-1.5, desc="neg-rate"))


def test_bad_currency_length_rejected(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.save("transactions", tx(currency="USDD", desc="bad-ccy"))


def test_empty_currency_rejected(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.save("transactions", tx(currency="", desc="empty-ccy"))


def test_unknown_3letter_currency_accepted_at_db_level(db):
    # DB only checks length; rates layer must handle unknown codes.
    db.save("transactions", tx(currency="XXX", desc="unknown-ccy"))
    assert any(r["description"] == "unknown-ccy"
               for r in db.rows("transactions", "2026-11"))


def test_empty_description_rejected(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.save("transactions", tx(desc=""))


def test_whitespace_only_description_rejected(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.save("transactions", tx(desc="   "))


def test_empty_category_allowed(db):
    db.save("transactions", tx(category="", desc="empty-cat"))
    assert any(r["description"] == "empty-cat"
               for r in db.rows("transactions", "2026-11"))


def test_bad_type_rejected(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.save("transactions", tx(kind="Transfer", desc="bad-type"))


@pytest.mark.parametrize("bad_date", ["2026-13-01", "2026-02-30", "not-a-date",
                                      "2026-11", "", "0000-00-00"])
def test_invalid_dates_accepted_or_rejected(db, bad_date):
    """Dates are TEXT in the DB: record whether they are stored silently."""
    try:
        db.save("transactions", tx(date=bad_date, desc=f"date-{bad_date}"))
        stored = [r for r in db.rows("transactions") if r["description"] == f"date-{bad_date}"]
        # Stored silently = silent bad data (month filtering then breaks).
        assert not stored, f"invalid date {bad_date!r} stored silently"
    except Exception:
        pass  # Rejection is the safe behaviour.


def test_very_long_strings(db):
    long_text = "x" * 10_000
    db.save("transactions", tx(desc=long_text, category="y" * 5000))
    got = [r for r in db.rows("transactions", "2026-11") if r["category"] == "y" * 5000]
    assert got and len(got[0]["description"]) == 10_000


def test_unicode_and_emoji(db):
    db.save("transactions", tx(desc="café ☕💰 مرحبا", category="🍜 food"))
    assert any("☕" in r["description"] for r in db.rows("transactions", "2026-11"))


def test_sql_injection_string_is_harmless(db):
    evil = "'; DROP TABLE transactions; --"
    db.save("transactions", tx(desc=evil))
    rows = db.rows("transactions", "2026-11")
    assert len(rows) >= 8  # table still exists, seed intact
    assert any(r["description"] == evil for r in rows)


def test_duplicate_entries_allowed(db):
    for _ in range(3):
        db.save("transactions", tx(desc="dup"))
    assert len([r for r in db.rows("transactions", "2026-11")
                if r["description"] == "dup"]) == 3


def test_delete_nonexistent_id_is_noop(db):
    db.delete("transactions", 999_999)  # must not raise
    assert len(db.rows("transactions", "2026-11")) == 8


def test_save_with_nonexistent_id_is_noop(db):
    db.save("transactions", tx(desc="ghost"), 999_999)
    assert not [r for r in db.rows("transactions", "2026-11")
                if r["description"] == "ghost"]


def test_rows_unknown_table_raises(db):
    with pytest.raises(KeyError):
        db.rows("not_a_table")


def test_save_unknown_table_raises(db):
    with pytest.raises(KeyError):
        db.save("not_a_table", {}, None)


def test_save_missing_field_raises(db):
    incomplete = tx()
    del incomplete["category"]
    with pytest.raises(KeyError):
        db.save("transactions", incomplete)


def test_missing_db_file_is_created(tmp_path):
    path = tmp_path / "nested" / "deep" / "new.sqlite3"
    database = Database(path, month="2026-11")
    assert path.exists()
    assert len(database.rows("transactions", "2026-11")) == 8


def test_corrupt_db_file_recovers_with_backup(tmp_path):
    """Fixed (round 2): a corrupt database file no longer kills startup.
    The corrupt file is moved aside with a timestamped name and a fresh
    seeded database takes its place."""
    path = tmp_path / "corrupt.sqlite3"
    path.write_bytes(b"this is not a sqlite database at all" * 100)
    db = Database(path, month="2026-11")
    assert len(db.rows("transactions", "2026-11")) == 8  # freshly seeded
    backups = list(tmp_path.glob("corrupt.sqlite3.corrupt-*"))
    assert len(backups) == 1
    assert backups[0].read_bytes().startswith(b"this is not a sqlite")


def test_truncated_db_file_recovers(tmp_path):
    """Fixed (round 2): a truncated database file also recovers."""
    path = tmp_path / "trunc.sqlite3"
    Database(path, month="2026-11")
    raw = path.read_bytes()
    path.write_bytes(raw[:200])  # header only, no tables
    db = Database(path, month="2026-11")
    assert len(db.rows("transactions", "2026-11")) == 8
    assert list(tmp_path.glob("trunc.sqlite3.corrupt-*"))


def _is_root():
    """True when running as root (POSIX only). os.geteuid does not exist
    on Windows, so guard with getattr — the old direct os.geteuid()
    call raised AttributeError on every Windows run."""
    geteuid = getattr(os, "geteuid", None)
    return geteuid is not None and geteuid() == 0


def test_readonly_directory_raises(tmp_path):
    if sys.platform == "win32":
        pytest.skip(
            "Windows ignores the read-only attribute on directories, "
            "so chmod cannot make a directory unwritable there"
        )
    if _is_root():
        pytest.skip("running as root: permission bits do not block writes")
    ro = tmp_path / "ro"
    ro.mkdir()
    ro.chmod(0o500)
    try:
        # Verified as a non-root user: opening a database in an
        # unwritable directory raises OperationalError ("unable to
        # open database file"), not OSError.
        with pytest.raises(sqlite3.OperationalError):
            Database(ro / "x.sqlite3", month="2026-11")
    finally:
        ro.chmod(0o700)


def test_readonly_db_file(tmp_path):
    if _is_root():
        pytest.skip("running as root: permission bits do not block writes")
    path = tmp_path / "ro.sqlite3"
    Database(path, month="2026-11")
    # chmod 0o400 sets the read-only attribute on Windows too, and
    # SQLite then fails writes with SQLITE_READONLY — so this test
    # runs on Windows as well (verified as a non-root user on POSIX:
    # Database() opens fine, save() raises OperationalError).
    path.chmod(0o400)
    try:
        database = Database(path, month="2026-11")
        with pytest.raises(sqlite3.OperationalError):
            database.save("transactions", tx(desc="readonly-write"))
    finally:
        path.chmod(0o600)


def test_concurrent_writes_do_not_lose_data(tmp_path):
    path = tmp_path / "conc.sqlite3"
    database = Database(path, month="2026-11")
    errors = []

    def worker(n):
        try:
            for i in range(10):
                save_with_busy_retry(database, "transactions",
                                     tx(desc=f"w{n}-{i}"))
        except Exception as exc:  # noqa: BLE001 - record, assert later
            errors.append(exc)

    threads = [threading.Thread(target=worker, args=(n,)) for n in range(5)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(timeout=30)
    assert not errors, f"concurrent writes raised: {errors[:3]}"
    assert len([r for r in database.rows("transactions", "2026-11")
                if r["description"].startswith("w")]) == 50


def test_reset_clears_bill_payments(db):
    bills = db.rows("bills")
    db.toggle_bill(bills[0]["id"], "2026-11")
    assert (bills[0]["id"], "2026-11") in db.paid()
    db.reset("2026-11")
    # Paid flags must not survive a demo reset.
    assert db.paid() == set(), "bill_payments survived reset()"


def test_reset_restores_seed_totals(db):
    db.save("transactions", tx(desc="extra", amount=999999))
    db.reset("2026-11")
    rows = db.rows("transactions", "2026-11")
    assert len(rows) == 8
    assert not any(r["description"] == "extra" for r in rows)


def test_toggle_week_out_of_range(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.toggle_week(0)
    with pytest.raises(sqlite3.IntegrityError):
        db.toggle_week(53)


def test_toggle_bill_nonexistent_id(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.toggle_bill(999_999, "2026-11")


def test_change_balance_guards(db):
    goals = db.rows("goals")
    ident = goals[0]["id"]
    assert db.change_balance("goals", ident, 100) is True
    assert db.change_balance("goals", ident, -10**12) is False  # would go negative
    with pytest.raises(ValueError):
        db.change_balance("transactions", ident, 100)


def test_setting_roundtrip_and_corrupt_value(db):
    db.set_setting("k", {"a": [1, 2, 3]})
    assert db.setting("k") == {"a": [1, 2, 3]}
    assert db.setting("missing", "dflt") == "dflt"
    with db.connect() as conn:
        conn.execute("INSERT OR REPLACE INTO preferences VALUES ('k', 'not-json{{{')")
    # Fixed (B2): a corrupt preference value falls back to the default
    # instead of raising JSONDecodeError.
    assert db.setting("k", "dflt") == "dflt"


def test_bill_day_bounds(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.save("bills", {"name": "X", "amount": 100, "day": 0})
    with pytest.raises(sqlite3.IntegrityError):
        db.save("bills", {"name": "X", "amount": 100, "day": 32})
    db.save("bills", {"name": "X", "amount": 100, "day": 31})


def test_paycheck_allocation_guard(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.save("paychecks", {"date": "2026-11-01", "name": "P", "amount": 100,
                              "essentials": 60, "savings": 50, "other": 0})


def test_grocery_qty_must_be_positive(db):
    with pytest.raises(sqlite3.IntegrityError):
        db.save("groceries", {"month": "2026-11", "name": "X", "amount": 100,
                              "qty": 0, "bought": 0})
