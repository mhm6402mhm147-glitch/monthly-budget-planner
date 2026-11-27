"""Multi-account profiles + presets tests."""

import json
import sqlite3

import pytest

from conftest import FakePage, tx
from src.app import Planner
from src.database import Database
from src.analytics import totals

# The schema as it was before profiles existed: no profiles table,
# no profile_id anywhere, budgets UNIQUE(month, name), and the old
# single-column primary keys on challenge / bill_payments.
OLD_SCHEMA = """
CREATE TABLE preferences (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE transactions (
    id INTEGER PRIMARY KEY, date TEXT NOT NULL,
    amount_usd_cents INTEGER NOT NULL CHECK(amount_usd_cents >= 0),
    amount_usd REAL GENERATED ALWAYS AS (amount_usd_cents / 100.0) VIRTUAL,
    amount_original REAL,
    currency TEXT NOT NULL CHECK(length(currency) = 3),
    exchange_rate REAL NOT NULL CHECK(exchange_rate > 0),
    category TEXT NOT NULL, payment_method TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('Income', 'Expense')),
    description TEXT NOT NULL CHECK(length(trim(description)) > 0)
);
CREATE TABLE budgets (
    id INTEGER PRIMARY KEY, month TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE,
    amount INTEGER NOT NULL CHECK(amount >= 0), UNIQUE(month, name)
);
CREATE TABLE bills (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0),
    day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 31)
);
CREATE TABLE bill_payments (
    bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
    month TEXT NOT NULL, PRIMARY KEY (bill_id, month)
);
CREATE TABLE subscriptions (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0),
    day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 31)
);
CREATE TABLE paychecks (
    id INTEGER PRIMARY KEY, date TEXT NOT NULL, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount > 0),
    essentials INTEGER NOT NULL CHECK(essentials >= 0),
    savings INTEGER NOT NULL CHECK(savings >= 0),
    other INTEGER NOT NULL CHECK(other >= 0),
    CHECK(essentials + savings + other <= amount)
);
CREATE TABLE debts (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0), target INTEGER NOT NULL CHECK(target > 0)
);
CREATE TABLE goals (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0), target INTEGER NOT NULL CHECK(target > 0)
);
CREATE TABLE accounts (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0),
    type TEXT NOT NULL CHECK(type IN ('Asset', 'Liability'))
);
CREATE TABLE challenge (
    week INTEGER PRIMARY KEY CHECK(week BETWEEN 1 AND 52)
);
CREATE TABLE meals (
    id INTEGER PRIMARY KEY, date TEXT NOT NULL, name TEXT NOT NULL, slot TEXT NOT NULL
);
CREATE TABLE groceries (
    id INTEGER PRIMARY KEY, month TEXT NOT NULL, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0), qty INTEGER NOT NULL CHECK(qty > 0),
    bought INTEGER NOT NULL DEFAULT 0 CHECK(bought IN (0, 1))
);
"""


def build_old_db(path, currency="PKR"):
    """An old single-profile database with a few real rows in it."""
    conn = sqlite3.connect(path)
    conn.executescript(OLD_SCHEMA)
    conn.execute("INSERT INTO preferences VALUES ('initialized', 'true')")
    conn.execute(
        "INSERT INTO preferences VALUES ('currency', ?)", (json.dumps(currency),)
    )
    conn.execute(
        "INSERT INTO transactions (date, amount_usd_cents, currency, exchange_rate,"
        " category, payment_method, type, description) VALUES"
        " ('2026-11-01', 320000, 'USD', 1.0, 'Salary', 'Bank transfer', 'Income', 'Paycheck'),"
        " ('2026-11-03', 105000, 'USD', 1.0, 'Housing', 'Bank transfer', 'Expense', 'Rent')"
    )
    conn.execute(
        "INSERT INTO budgets (month, name, amount) VALUES ('2026-11', 'Groceries', 40000)"
    )
    conn.execute("INSERT INTO bills (name, amount, day) VALUES ('Rent', 105000, 3)")
    conn.execute("INSERT INTO bill_payments VALUES (1, '2026-11')")
    conn.execute("INSERT INTO challenge VALUES (5)")
    conn.commit()
    conn.close()


def test_migration_from_old_single_profile_db(tmp_path):
    path = tmp_path / "old.sqlite3"
    build_old_db(path, currency="PKR")
    db = Database(path, month="2026-11")
    profiles = db.list_profiles()
    assert len(profiles) == 1
    assert profiles[0]["id"] == 1
    assert profiles[0]["name"] == "Personal"
    assert profiles[0]["kind"] == "personal"
    assert profiles[0]["preset"] == "personal"
    # The old global currency preference became profile 1's currency.
    assert profiles[0]["currency"] == "PKR"
    assert db.setting("currency") == "PKR"
    # All old rows survived, as profile 1.
    assert len(db.rows("transactions", "2026-11")) == 2
    assert len(db.rows("budgets", "2026-11")) == 1
    assert db.weeks() == {5}
    assert db.paid() == {(1, "2026-11")}
    # The old budgets UNIQUE(month, name) is now per-profile: a second
    # profile may have its own "Groceries" budget.
    db.create_profile("Family", "family", "family", "USD", month="2026-11")
    assert len(db.rows("budgets", "2026-11")) == 8
    db.set_profile(1)
    assert len(db.rows("budgets", "2026-11")) == 1


def test_migration_with_invalid_old_currency_falls_back_to_usd(tmp_path):
    path = tmp_path / "old.sqlite3"
    build_old_db(path, currency="XXX")
    db = Database(path, month="2026-11")
    assert db.list_profiles()[0]["currency"] == "USD"


def test_demo_totals_unchanged_for_default_profile(db):
    assert len(db.rows("transactions", "2026-11")) == 8
    income, expenses, net = totals(db.rows("transactions", "2026-11"))
    assert (income, expenses, net) == (355000, 213100, 141900)
    assert db.list_profiles()[0]["name"] == "Personal"


def test_profile_isolation(db):
    family = db.create_profile("Family", "family", "family", "PKR", month="2026-11")
    assert db.profile_id == family["id"]
    assert db.setting("currency") == "PKR"
    db.save("transactions", tx(desc="FamilyShop"))
    assert len(db.rows("transactions", "2026-11")) == 1
    db.set_profile(1)
    assert db.setting("currency") == "USD"
    mine = db.rows("transactions", "2026-11")
    assert len(mine) == 8
    assert not [r for r in mine if r["description"] == "FamilyShop"]
    # The family profile's data is untouched by profile 1's reads.
    db.set_profile(family["id"])
    assert len(db.rows("transactions", "2026-11")) == 1
    assert db.rows("transactions", "2026-11")[0]["description"] == "FamilyShop"


def test_switch_to_unknown_profile_is_noop(db):
    assert db.set_profile(999) is False
    assert db.profile_id == 1
    assert db.setting("currency") == "USD"


def test_delete_profile_guard_and_scope(db):
    assert db.delete_profile(1) is False  # cannot delete the last profile
    assert db.delete_profile(999) is False  # unknown id
    family = db.create_profile("Family", "family", "family", "USD", month="2026-11")
    db.save("transactions", tx(desc="FamilyShop"))
    assert db.delete_profile(family["id"]) is True
    assert len(db.list_profiles()) == 1
    # Only the family profile's data is gone; profile 1 is intact.
    assert len(db.rows("transactions", "2026-11")) == 8
    assert not [r for r in db.rows("transactions", "2026-11")
                if r["description"] == "FamilyShop"]


def test_delete_active_profile_falls_back_to_first(db):
    family = db.create_profile("Family", "family", "family", "USD", month="2026-11")
    assert db.profile_id == family["id"]
    assert db.delete_profile(family["id"]) is True
    assert db.profile_id == 1
    assert db.setting("currency") == "USD"


def test_rename_profile(db):
    assert db.rename_profile(1, "  ") is False
    assert db.rename_profile(999, "Nope") is False
    assert db.rename_profile(1, "  Mine  ") is True
    assert db.list_profiles()[0]["name"] == "Mine"


def test_corrupt_profile_row_falls_back_safely(tmp_path):
    path = tmp_path / "c.sqlite3"
    db = Database(path, month="2026-11")
    with db.connect() as conn:
        conn.execute(
            "UPDATE profiles SET currency = 'XXX', kind = 'bogus', preset = 'bogus' WHERE id = 1"
        )
        conn.execute(
            "INSERT OR REPLACE INTO preferences VALUES ('active_profile_id', '999')"
        )
    reopened = Database(path, month="2026-11")
    assert reopened.profile_id == 1  # unknown active id -> profile 1
    profile = reopened.list_profiles()[0]
    assert profile["currency"] == "USD"
    assert profile["kind"] == "custom"
    assert profile["preset"] == "blank"
    app = Planner(FakePage(), reopened)
    assert app.currency == "USD"
    app.render()


def test_corrupt_active_profile_json_falls_back(tmp_path):
    path = tmp_path / "c.sqlite3"
    db = Database(path, month="2026-11")
    with db.connect() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO preferences VALUES ('active_profile_id', 'not-json')"
        )
    assert Database(path, month="2026-11").profile_id == 1


def test_preset_seeding(db):
    expected_budgets = {
        "personal": 6, "family": 8, "organization": 6, "wedding": 12,
        "yearly-saving": 5, "goal-saving": 3, "blank": 0,
    }
    for preset, budget_count in expected_budgets.items():
        profile = db.create_profile(
            f"P-{preset}", "personal", preset, "USD", month="2026-11"
        )
        assert db.profile_id == profile["id"]
        # Preset profiles start with structure, no transactions.
        assert db.rows("transactions", "2026-11") == [], preset
        assert len(db.rows("budgets", "2026-11")) == budget_count, preset
        db.set_profile(1)
    # Wedding preset matches the Wedding Planner Sheets exactly.
    db.set_profile(2)  # personal is profile 2 (created first above)
    assert sum(b["amount"] for b in db.rows("budgets", "2026-11")) == 105000 + 40000 + 20000 + 20000 + 32000 + 12000
    wedding = db.create_profile("W", "family", "wedding", "USD", month="2026-11")
    assert sum(b["amount"] for b in db.rows("budgets", "2026-11")) == 3075000
    goals = db.rows("goals")
    assert any(g["name"] == "Wedding fund" and g["target"] == 3075000 for g in goals)
    # Yearly-saving preset: 52-week challenge fund target $1,378.
    yearly = db.create_profile("Y", "personal", "yearly-saving", "USD", month="2026-11")
    goals = db.rows("goals")
    assert any(g["name"] == "52-week challenge fund" and g["target"] == 137800 for g in goals)
    # Blank preset is empty.
    blank = db.create_profile("B", "custom", "blank", "USD", month="2026-11")
    assert db.rows("budgets", "2026-11") == []
    assert db.rows("bills") == []
    assert db.rows("goals") == []
    assert db.rows("subscriptions") == []
    assert db.weeks() == set()
    # Unknown preset / kind fall back safely.
    weird = db.create_profile("X", "nonsense", "nonsense", "XXX", month="2026-11")
    assert weird["preset"] == "blank"
    assert weird["kind"] == "custom"
    assert weird["currency"] == "USD"


def test_personal_preset_mirrors_demo_structure(db):
    profile = db.create_profile("P2", "personal", "personal", "USD", month="2026-11")
    assert len(db.rows("budgets", "2026-11")) == 6
    assert len(db.rows("bills")) == 3
    assert len(db.rows("subscriptions")) == 6
    assert len(db.rows("goals")) == 3
    assert len(db.rows("debts")) == 2
    assert db.weeks() == set(range(1, 21))
    assert db.rows("transactions", "2026-11") == []  # no demo transactions


def test_currency_is_per_profile(db):
    db.set_setting("currency", "EUR")
    assert db.list_profiles()[0]["currency"] == "EUR"
    family = db.create_profile("Family", "family", "family", "PKR", month="2026-11")
    assert db.setting("currency") == "PKR"
    db.set_profile(1)
    assert db.setting("currency") == "EUR"
    # The legacy preference alias still works both ways.
    db.set_setting("currency", "XXX")
    assert db.setting("currency") == "USD"
    assert db.list_profiles()[0]["currency"] == "USD"


def test_reset_is_scoped_to_active_profile(db):
    family = db.create_profile("Family", "family", "family", "PKR", month="2026-11")
    db.save("transactions", tx(desc="FamilyShop"))
    assert len(db.rows("transactions", "2026-11")) == 1
    # Resetting profile 1 leaves the family profile untouched.
    db.set_profile(1)
    db.reset("2026-11")
    assert len(db.rows("transactions", "2026-11")) == 8
    db.set_profile(family["id"])
    assert len(db.rows("transactions", "2026-11")) == 1
    # Resetting the family profile re-seeds its preset, not demo data.
    db.reset("2026-11")
    assert db.rows("transactions", "2026-11") == []
    assert len(db.rows("budgets", "2026-11")) == 8
    db.set_profile(1)
    assert len(db.rows("transactions", "2026-11")) == 8


def test_csv_export_is_scoped_to_active_profile(db):
    family = db.create_profile("Family", "family", "family", "PKR", month="2026-11")
    db.save("transactions", tx(desc="FamilyShop"))
    csv_family = db.export_transactions_csv("2026-11")
    assert "FamilyShop" in csv_family
    assert "Paycheck" not in csv_family
    db.set_profile(1)
    csv_mine = db.export_transactions_csv("2026-11")
    assert "Paycheck" in csv_mine
    assert "FamilyShop" not in csv_mine


def test_rows_keep_their_old_shape(db):
    row = db.rows("transactions", "2026-11")[0]
    assert "profile_id" not in row
    assert set(row) == {
        "id", "date", "amount_usd_cents", "amount_usd", "amount_original",
        "currency", "exchange_rate", "category", "payment_method",
        "type", "description",
    }


def test_planner_profile_switch_and_create(planner):
    app, page = planner
    assert len(app.profiles) == 1
    assert app.active_profile["id"] == 1
    assert app.currency == "USD"
    app.create_profile("Family", "family", "family", "PKR")
    assert app.active_profile["name"] == "Family"
    assert app.currency == "PKR"
    assert len(app.profiles) == 2
    app.switch_profile(1)
    assert app.active_profile["id"] == 1
    assert app.currency == "USD"
    app.switch_profile(999)  # unknown: no crash, no change
    assert app.active_profile["id"] == 1
    app.active = "settings"
    app.render()  # Profiles panel renders with 2 profiles
    app.active = "dashboard"
    app.render()


def test_planner_starts_on_stored_active_profile(tmp_path):
    path = tmp_path / "p.sqlite3"
    db = Database(path, month="2026-11")
    family = db.create_profile("Family", "family", "family", "PKR", month="2026-11")
    reopened = Database(path, month="2026-11")
    assert reopened.profile_id == family["id"]
    app = Planner(FakePage(), reopened)
    assert app.active_profile["id"] == family["id"]
    assert app.currency == "PKR"
