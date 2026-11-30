"""SQLite repository. Monetary calculations use fixed hundredths of the profile currency."""

from contextlib import contextmanager
from datetime import date
from pathlib import Path
import json
import os
import sqlite3
import sys

FIELDS = {
    "transactions": (
        "date",
        "amount_minor",
        "category",
        "payment_method",
        "type",
        "description",
    ),
    "presets": ("section", "name", "date", "amount", "status", "notes"),
    "budgets": ("month", "name", "amount"),
    "bills": ("name", "amount", "day"),
    "paychecks": ("date", "name", "amount", "essentials", "savings", "other"),
    "subscriptions": ("name", "amount", "day"),
    "debts": ("name", "amount", "target"),
    "goals": ("name", "amount", "target"),
    "accounts": ("name", "amount", "type"),
    "meals": ("date", "name", "slot"),
    "groceries": ("month", "name", "amount", "qty", "bought"),
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS preferences (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY,
    date TEXT NOT NULL,
    amount_minor INTEGER NOT NULL CHECK(amount_minor >= 0),
    category TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('Income', 'Expense')),
    description TEXT NOT NULL CHECK(length(trim(description)) > 0)
);
CREATE INDEX IF NOT EXISTS transactions_date ON transactions(date);
CREATE TABLE IF NOT EXISTS presets (
    id INTEGER PRIMARY KEY, section TEXT NOT NULL, name TEXT NOT NULL, date TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0), status TEXT NOT NULL, notes TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY, month TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE,
    amount INTEGER NOT NULL CHECK(amount >= 0), UNIQUE(month, name)
);
CREATE TABLE IF NOT EXISTS bills (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0),
    day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 31)
);
CREATE TABLE IF NOT EXISTS bill_payments (
    bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
    month TEXT NOT NULL, PRIMARY KEY (bill_id, month)
);
CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0),
    day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 31)
);
CREATE TABLE IF NOT EXISTS paychecks (
    id INTEGER PRIMARY KEY, date TEXT NOT NULL, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount > 0),
    essentials INTEGER NOT NULL CHECK(essentials >= 0),
    savings INTEGER NOT NULL CHECK(savings >= 0),
    other INTEGER NOT NULL CHECK(other >= 0),
    CHECK(essentials + savings + other <= amount)
);
CREATE TABLE IF NOT EXISTS debts (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0), target INTEGER NOT NULL CHECK(target > 0)
);
CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0), target INTEGER NOT NULL CHECK(target > 0)
);
CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0),
    type TEXT NOT NULL CHECK(type IN ('Asset', 'Liability'))
);
CREATE TABLE IF NOT EXISTS challenge (
    week INTEGER PRIMARY KEY CHECK(week BETWEEN 1 AND 52)
);
CREATE TABLE IF NOT EXISTS meals (
    id INTEGER PRIMARY KEY, date TEXT NOT NULL, name TEXT NOT NULL, slot TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS groceries (
    id INTEGER PRIMARY KEY, month TEXT NOT NULL, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0), qty INTEGER NOT NULL CHECK(qty > 0),
    bought INTEGER NOT NULL DEFAULT 0 CHECK(bought IN (0, 1))
);
"""


def default_path():
    if path := os.environ.get("BUDGET_STORAGE_DIR") or os.environ.get("FLET_APP_STORAGE_DATA"):
        return Path(path) / "budget.sqlite3"
    if sys.platform == "win32":
        root = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local")
    elif sys.platform == "darwin":
        root = Path.home() / "Library" / "Application Support"
    else:
        root = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    return root / "monthly-budget-planner-native" / "budget.sqlite3"


class Database:
    def __init__(self, path=None, month=None, seed=True):
        self.path = Path(path or default_path())
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.executescript(SCHEMA)
            db.execute("BEGIN IMMEDIATE")
            cols = {row["name"] for row in db.execute("PRAGMA table_xinfo(transactions)")}
            if "amount_usd_cents" in cols:
                db.execute("ALTER TABLE transactions RENAME TO legacy_transactions")
                start = SCHEMA.index("CREATE TABLE IF NOT EXISTS transactions")
                end = SCHEMA.index("CREATE INDEX", start)
                db.execute(SCHEMA[start:end])
                db.execute("INSERT INTO transactions (id,date,amount_minor,category,payment_method,type,description) "
                           "SELECT id,date,amount_usd_cents,category,payment_method,type,description FROM legacy_transactions")
                db.execute("DROP TABLE legacy_transactions")
                db.execute("CREATE INDEX IF NOT EXISTS transactions_date ON transactions(date)")
                db.execute("INSERT OR REPLACE INTO preferences VALUES ('currency', ?)", (json.dumps("USD"),))
            self.fresh = not db.execute("SELECT 1 FROM preferences WHERE key = 'initialized'").fetchone()
            if self.fresh:
                if seed:
                    self.seed(db, month or date.today().isoformat()[:7])
                db.execute("INSERT INTO preferences VALUES ('initialized', 'true')")

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        try:
            with db:
                yield db
        finally:
            db.close()

    def setting(self, key, default=None):
        with self.connect() as db:
            row = db.execute(
                "SELECT value FROM preferences WHERE key = ?", (key,)
            ).fetchone()
        return json.loads(row["value"]) if row else default

    def set_setting(self, key, value):
        with self.connect() as db:
            db.execute(
                "INSERT OR REPLACE INTO preferences VALUES (?, ?)",
                (key, json.dumps(value)),
            )

    def rows(self, table, month=None):
        cols = FIELDS[table]
        month_col = "month" if "month" in cols else "date" if "date" in cols else None
        clause = f"WHERE substr({month_col}, 1, 7) = ?" if month and month_col else ""
        order = "date DESC, id DESC" if "date" in cols else "id"
        with self.connect() as db:
            return [
                dict(row)
                for row in db.execute(
                    f"SELECT * FROM {table} {clause} ORDER BY {order}",
                    (month,) if clause else (),
                )
            ]

    @staticmethod
    def insert(db, table, rows):
        fields = FIELDS[table]
        values = ",".join("?" for _ in fields)
        db.executemany(
            f"INSERT INTO {table} ({','.join(fields)}) VALUES ({values})", rows
        )

    def save(self, table, values, ident=None):
        fields = FIELDS[table]
        params = tuple(values[field] for field in fields)
        with self.connect() as db:
            if ident is None:
                self.insert(db, table, [params])
            else:
                if table == "budgets":
                    old = db.execute(
                        "SELECT name, month FROM budgets WHERE id = ?", (ident,)
                    ).fetchone()
                    if old and old["name"] != values["name"]:
                        db.execute(
                            "UPDATE transactions SET category = ? WHERE type = 'Expense' "
                            "AND substr(date, 1, 7) = ? AND (CASE WHEN category = '' THEN 'Uncategorized' ELSE category END) = ?",
                            (values["name"], old["month"], old["name"]),
                        )
                updates = ",".join(f"{field} = ?" for field in fields)
                db.execute(
                    f"UPDATE {table} SET {updates} WHERE id = ?", (*params, ident)
                )

    def delete(self, table, ident):
        FIELDS[table]  # Only registered tables may be interpolated.
        with self.connect() as db:
            db.execute(f"DELETE FROM {table} WHERE id = ?", (ident,))

    def paid(self):
        with self.connect() as db:
            return {
                (row["bill_id"], row["month"])
                for row in db.execute("SELECT * FROM bill_payments")
            }

    def toggle_bill(self, ident, month):
        with self.connect() as db:
            if not db.execute(
                "DELETE FROM bill_payments WHERE bill_id = ? AND month = ?",
                (ident, month),
            ).rowcount:
                db.execute("INSERT INTO bill_payments VALUES (?, ?)", (ident, month))

    def weeks(self):
        with self.connect() as db:
            return {row["week"] for row in db.execute("SELECT week FROM challenge")}

    def toggle_week(self, week):
        with self.connect() as db:
            if not db.execute("DELETE FROM challenge WHERE week = ?", (week,)).rowcount:
                db.execute("INSERT INTO challenge VALUES (?)", (week,))

    def change_balance(self, table, ident, signed_cents):
        if table not in ("goals", "debts"):
            raise ValueError(table)
        with self.connect() as db:
            return bool(
                db.execute(
                    f"UPDATE {table} SET amount = amount + ? WHERE id = ? AND amount + ? >= 0",
                    (signed_cents, ident, signed_cents),
                ).rowcount
            )

    def reset(self, month):
        with self.connect() as db:
            for table in (*FIELDS, "challenge"):
                db.execute(f"DELETE FROM {table}")
            self.seed(db, month)

    def snapshot(self):
        with self.connect() as db:
            db.execute("BEGIN")
            data = {table: [dict(row) for row in db.execute(f"SELECT * FROM {table}")]
                    for table in (*FIELDS, "bill_payments", "challenge")}
            data["preferences"] = {row["key"]: json.loads(row["value"]) for row in db.execute(
                "SELECT * FROM preferences WHERE key IN ('currency','language','bill_lead_days','custom_categories')"
            )}
        return data

    def restore(self, data):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            for table, fields in FIELDS.items():
                db.execute(f"DELETE FROM {table}")
                columns = ("id", *fields)
                slots = ",".join("?" for _ in columns)
                rows = data[table]
                for row in rows:
                    if type(row["id"]) is not int:
                        raise ValueError("Invalid record ID")
                    for field in fields:
                        value = row[field]
                        if field in {"amount", "amount_minor", "target", "day", "qty", "bought", "essentials", "savings", "other"}:
                            if type(value) is not int or not 0 <= value <= 100_000_000_000:
                                raise ValueError("Invalid monetary amount or count")
                        elif not isinstance(value, str):
                            raise ValueError("Invalid text field")
                        elif field == "date":
                            if date.fromisoformat(value).isoformat() != value:
                                raise ValueError("Invalid date")
                        elif field == "month":
                            if date.fromisoformat(value + "-01").isoformat()[:7] != value:
                                raise ValueError("Invalid month")
                    db.execute(f"INSERT INTO {table} ({','.join(columns)}) VALUES ({slots})",
                               tuple(row[field] for field in columns))
            db.execute("DELETE FROM bill_payments")
            db.execute("DELETE FROM challenge")
            db.executemany("INSERT INTO bill_payments VALUES (?,?)",
                           [(r["bill_id"], r["month"]) for r in data["bill_payments"]])
            db.executemany("INSERT INTO challenge VALUES (?)", [(r["week"],) for r in data["challenge"]])
            names = data["preferences"].get("custom_categories", [])
            if not isinstance(names, list) or any(
                not isinstance(name, str) or not name.strip() or len(name) > 100 for name in names
            ):
                raise ValueError("Invalid transaction categories")
            for key, val in data["preferences"].items():
                if key in ("currency", "language", "bill_lead_days", "custom_categories"):
                    db.execute("INSERT OR REPLACE INTO preferences VALUES (?,?)", (key, json.dumps(val)))

    def append_transactions(self, rows):
        with self.connect() as db:
            self.insert(db, "transactions", rows)

    def seed(self, db, month):
        d = lambda day: f"{month}-{day:02}"
        self.insert(
            db,
            "transactions",
            [
                (d(day), amount, category, method, kind, name)
                for day, amount, category, method, kind, name in [
                    (1, 320000, "Salary", "Bank transfer", "Income", "Paycheck"),
                    (
                        12,
                        35000,
                        "Freelance",
                        "Bank transfer",
                        "Income",
                        "Freelance work",
                    ),
                    (3, 105000, "Housing", "Bank transfer", "Expense", "Rent"),
                    (8, 34550, "Groceries", "Card", "Expense", "Grocery shops"),
                    (10, 16223, "Utilities", "Card", "Expense", "Utility bills"),
                    (14, 16000, "Transport", "Card", "Expense", "Fuel and transit"),
                    (
                        16,
                        31927,
                        "Subscriptions",
                        "Card",
                        "Expense",
                        "Monthly subscriptions",
                    ),
                    (18, 9400, "Personal", "Cash", "Expense", "Personal spending"),
                ]
            ],
        )
        self.insert(
            db,
            "budgets",
            [
                (month, name, amount)
                for name, amount in [
                    ("Housing", 105000),
                    ("Groceries", 40000),
                    ("Utilities", 20000),
                    ("Transport", 20000),
                    ("Subscriptions", 32000),
                    ("Personal", 12000),
                ]
            ],
        )
        self.insert(
            db,
            "bills",
            [("Rent", 105000, 3), ("Internet", 6000, 10), ("Electricity", 10223, 16)],
        )
        self.insert(
            db,
            "subscriptions",
            [
                ("Streaming bundle", 2999, 4),
                ("Fitness membership", 6900, 7),
                ("Software suite", 5999, 12),
                ("Mobile plan", 7999, 16),
                ("Cloud storage", 999, 20),
                ("Meal membership", 7031, 25),
            ],
        )
        self.insert(
            db,
            "paychecks",
            [
                (d(1), "Paycheck", 320000, 180000, 60000, 20000),
                (d(12), "Freelance work", 35000, 10000, 15000, 5000),
            ],
        )
        self.insert(
            db,
            "debts",
            [("Auto loan", 950000, 1400000), ("Credit card", 400000, 520000)],
        )
        self.insert(
            db,
            "goals",
            [
                ("Emergency fund", 200000, 500000),
                ("Vacation", 57000, 250000),
                ("Home upgrades", 20000, 150000),
            ],
        )
        self.insert(
            db,
            "accounts",
            [
                ("Home equity value", 5800000, "Asset"),
                ("Investments", 997000, "Asset"),
                ("Cash and savings", 390000, "Asset"),
                ("Other liabilities", 0, "Liability"),
            ],
        )
        self.insert(
            db,
            "meals",
            [
                (d(5), "Lemon chicken and rice", "Dinner"),
                (d(6), "Black bean tacos", "Dinner"),
                (d(7), "Roasted vegetable wraps", "Lunch"),
            ],
        )
        self.insert(
            db,
            "groceries",
            [
                (month, "Chicken breast", 900, 1, 0),
                (month, "Brown rice", 350, 1, 0),
                (month, "Bell peppers", 150, 3, 0),
            ],
        )
