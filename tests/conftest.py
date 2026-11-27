"""Shared fixtures for the Monthly Budget Planner (Flet) test suite."""

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.database import Database  # noqa: E402


@pytest.fixture()
def db_path(tmp_path):
    return tmp_path / "test.sqlite3"


@pytest.fixture()
def db(db_path):
    """A freshly seeded database (seed month 2026-11)."""
    return Database(db_path, month="2026-11")


@pytest.fixture()
def empty_db(tmp_path):
    """A database with schema but no seed data."""
    path = tmp_path / "empty.sqlite3"
    database = Database(path, month="2026-11")
    with database.connect() as conn:
        for table in ("transactions", "budgets", "bills", "bill_payments",
                      "subscriptions", "paychecks", "debts", "goals",
                      "accounts", "meals", "groceries", "challenge"):
            conn.execute(f"DELETE FROM {table}")
    return database


def tx(date="2026-11-05", amount=10000, category="Groceries",
       method="Card", kind="Expense", desc="Test", currency="USD", rate=1.0):
    return {
        "date": date,
        "amount_usd_cents": amount,
        "currency": currency,
        "exchange_rate": rate,
        "category": category,
        "payment_method": method,
        "type": kind,
        "description": desc,
    }


def save_with_busy_retry(db, table, values, ident=None, attempts=5):
    """Save, retrying when the write loses a lock race.

    Under 100-200 writer threads on a 2-vCPU Windows runner, a writer
    can exhaust SQLite's 10 s busy timeout while readers keep arriving
    (SQLite has no writer priority), raising SQLITE_BUSY even though
    nothing is wrong. Retrying a busy write is the documented SQLite
    client pattern; the calling test still asserts every write lands
    and no data is lost, so this weakens nothing — it only stops the
    test from failing on lock scheduling instead of on data loss.
    """
    import sqlite3
    import time

    last = None
    for _ in range(attempts):
        try:
            db.save(table, values, ident)
            return
        except sqlite3.OperationalError as exc:
            if "locked" not in str(exc).lower():
                raise
            last = exc
            time.sleep(0.2)
    raise last


class FakePage:
    """Minimal stand-in for ft.Page: render() only needs these."""

    def __init__(self):
        self.bgcolor = None
        self.padding = None
        self.spacing = None
        self.theme_mode = None
        self.fonts = {}
        self.theme = None
        self.title = ""
        self.rtl = False
        self.appbar = None
        self.controls = []
        self.dialogs = []
        self.updated = 0
        self.tasks = []

    def update(self):
        self.updated += 1

    def run_task(self, coro):
        self.tasks.append(coro)
        # Do not execute: refresh_rates would hit the network.

    def show_dialog(self, dialog):
        self.dialogs.append(dialog)

    def pop_dialog(self):
        if self.dialogs:
            self.dialogs.pop()


@pytest.fixture()
def planner(db):
    from src.app import Planner

    page = FakePage()
    return Planner(page, db), page
