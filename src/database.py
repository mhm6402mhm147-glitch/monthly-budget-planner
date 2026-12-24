"""SQLite repository. Monetary calculations use fixed hundredths of the profile currency."""

from contextlib import contextmanager
from datetime import date
from decimal import Decimal

from .ledger import CATEGORIES, MONEY_FIELDS, convert_minor, due_date, posting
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
    "debts": ("name", "amount", "target", "deadline"),
    "goals": ("name", "amount", "target", "deadline"),
    "accounts": ("name", "amount", "type"),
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
CREATE TABLE IF NOT EXISTS linked_transactions (
    transaction_id INTEGER PRIMARY KEY REFERENCES transactions(id) ON DELETE CASCADE,
    source TEXT NOT NULL, record TEXT NOT NULL, UNIQUE(source, record)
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
                db.execute("DROP TABLE linked_transactions")
                db.execute("ALTER TABLE transactions RENAME TO legacy_transactions")
                start = SCHEMA.index("CREATE TABLE IF NOT EXISTS transactions")
                end = SCHEMA.index("CREATE TABLE IF NOT EXISTS linked_transactions", start)
                db.execute(SCHEMA[start:end])
                db.execute("INSERT INTO transactions (id,date,amount_minor,category,payment_method,type,description) "
                           "SELECT id,date,amount_usd_cents,category,payment_method,type,description FROM legacy_transactions")
                db.execute("DROP TABLE legacy_transactions")
                links = SCHEMA.index("CREATE TABLE IF NOT EXISTS linked_transactions")
                db.execute(SCHEMA[links:SCHEMA.index("CREATE INDEX", links)])
                db.execute("CREATE INDEX IF NOT EXISTS transactions_date ON transactions(date)")
                db.execute("INSERT OR REPLACE INTO preferences VALUES ('currency', ?)", (json.dumps("USD"),))
            # Clean both old planner tables and their generated postings in each profile.
            db.execute("DELETE FROM transactions WHERE id IN "
                       "(SELECT transaction_id FROM linked_transactions WHERE source IN ('meals', 'groceries'))")
            db.execute("DROP TABLE IF EXISTS meals")
            db.execute("DROP TABLE IF EXISTS groceries")
            for table in ("debts", "goals"):
                if "deadline" not in {row["name"] for row in db.execute(f"PRAGMA table_info({table})")}:
                    db.execute(f"ALTER TABLE {table} ADD COLUMN deadline TEXT NOT NULL DEFAULT ''")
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
                    f"SELECT * FROM {table}" +
                    (" LEFT JOIN linked_transactions ON id = transaction_id" if table == "transactions" else "") +
                    f" {clause} ORDER BY {order}",
                    (month,) if clause else (),
                )
            ]

    @staticmethod
    def insert(db, table, rows):
        fields = FIELDS[table]
        values = ",".join("?" for _ in fields)
        if table in ("goals", "debts"):
            rows = [(*row, "") if len(row) == 3 else row for row in rows]
        db.executemany(
            f"INSERT INTO {table} ({','.join(fields)}) VALUES ({values})", rows
        )

    @staticmethod
    def _linked(db, source, record, values=None, create=False):
        record = str(record)
        linked = db.execute(
            "SELECT transaction_id FROM linked_transactions WHERE source = ? AND record = ?",
            (source, record),
        ).fetchone()
        if linked:
            if values is None:
                db.execute("DELETE FROM transactions WHERE id = ?", (linked[0],))
            else:
                columns = ", ".join(field + " = ?" for field in FIELDS["transactions"])
                db.execute(f"UPDATE transactions SET {columns} WHERE id = ?", (*values, linked[0]))
        elif create and values is not None:
            ident = db.execute(
                "INSERT INTO transactions (date,amount_minor,category,payment_method,type,description) VALUES (?,?,?,?,?,?)",
                values,
            ).lastrowid
            db.execute("INSERT INTO linked_transactions VALUES (?,?,?)", (ident, source, record))

    def save(self, table, values, ident=None, month=None):
        fields = FIELDS[table]
        params = tuple(values.get(field, "") if field == "deadline" else values[field] for field in fields)
        with self.connect() as db:
            created = ident is None
            previous = db.execute(f"SELECT amount FROM {table} WHERE id = ?", (ident,)).fetchone() if (
                not created and table in ("goals", "debts")
            ) else None
            if created:
                columns = ",".join(fields)
                slots = ",".join("?" for _ in fields)
                ident = db.execute(f"INSERT INTO {table} ({columns}) VALUES ({slots})", params).lastrowid
            else:
                if table == "transactions" and db.execute("SELECT 1 FROM linked_transactions WHERE transaction_id = ?", (ident,)).fetchone():
                    return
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

            if table in CATEGORIES:
                existing = db.execute("SELECT date, amount_minor FROM transactions JOIN linked_transactions ON id = transaction_id "
                                      "WHERE source = ? AND record = ?", (table, str(ident))).fetchone()
                booked_month = existing[0][:7] if existing else month or date.today().isoformat()[:7]
                entry = posting(table, values, booked_month)
                if previous and existing:
                    entry = (entry[0], max(0, existing["amount_minor"] + entry[1] - previous["amount"]), *entry[2:])
                self._linked(db, table, ident, entry, created)

    def delete(self, table, ident):
        FIELDS[table]
        with self.connect() as db:
            if table == "transactions" and db.execute("SELECT 1 FROM linked_transactions WHERE transaction_id = ?", (ident,)).fetchone():
                return
            self._linked(db, table, ident)
            db.execute(f"DELETE FROM {table} WHERE id = ?", (ident,))

    def paid(self):
        with self.connect() as db:
            return {
                (row["bill_id"], row["month"])
                for row in db.execute("SELECT * FROM bill_payments")
            }

    def toggle_bill(self, ident, month):
        with self.connect() as db:
            key = f"{month}/{ident}"
            if db.execute("DELETE FROM bill_payments WHERE bill_id = ? AND month = ?", (ident, month)).rowcount:
                self._linked(db, "bill-payment", key)
                return
            db.execute("INSERT INTO bill_payments VALUES (?, ?)", (ident, month))
            booked = db.execute(
                "SELECT 1 FROM linked_transactions JOIN transactions ON transaction_id = id "
                "WHERE source = 'bills' AND record = ? AND substr(date, 1, 7) = ?", (str(ident), month),
            ).fetchone()
            if not booked:
                bill = dict(db.execute("SELECT * FROM bills WHERE id = ?", (ident,)).fetchone())
                self._linked(db, "bill-payment", key, posting("bills", bill, month), True)

    def weeks(self):
        with self.connect() as db:
            return {row["week"] for row in db.execute("SELECT week FROM challenge")}

    def toggle_week(self, week, month=None):
        with self.connect() as db:
            if db.execute("DELETE FROM challenge WHERE week = ?", (week,)).rowcount:
                self._linked(db, "challenge", week)
                return
            db.execute("INSERT INTO challenge VALUES (?)", (week,))
            saved = db.execute("SELECT value FROM preferences WHERE key = 'challenge_amounts'").fetchone()
            amount = json.loads(saved[0])[week - 1] if saved else week * 100
            posted = (month or date.today().isoformat()[:7]) + "-01"
            self._linked(db, "challenge", week,
                         (posted, amount, "Savings contribution", "Other", "Expense", f"Savings challenge · {week}"), True)

    def change_balance(self, table, ident, signed_cents, month=None):
        if table not in ("goals", "debts"):
            raise ValueError(table)
        with self.connect() as db:
            changed = db.execute(
                f"UPDATE {table} SET amount = amount + ? WHERE id = ? AND amount + ? >= 0",
                (signed_cents, ident, signed_cents),
            ).rowcount
            if changed:
                name = db.execute(f"SELECT name FROM {table} WHERE id = ?", (ident,)).fetchone()[0]
                category = "Savings contribution" if table == "goals" else "Debt payment"
                posted = (month or date.today().isoformat()[:7]) + "-01"
                event = db.execute("SELECT coalesce(max(id),0) + 1 FROM transactions").fetchone()[0]
                self._linked(db, table + "-activity", event,
                             (posted, abs(signed_cents), category, "Other", "Expense", name), True)
            return bool(changed)

    def convert_currency(self, old, new, ratio):
        rate = Decimal(str(ratio))
        if not rate.is_finite() or rate <= 0:
            raise ValueError("Invalid exchange rate")
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            current = db.execute("SELECT value FROM preferences WHERE key = 'currency'").fetchone()
            if (json.loads(current[0]) if current else "USD") != old or new == old:
                return
            for table, fields in FIELDS.items():
                money = [key for key in fields if key in MONEY_FIELDS]
                if not money:
                    continue
                assignments = ", ".join(key + "=?" for key in money)
                for row in db.execute(f"SELECT * FROM {table}").fetchall():
                    converted = {key: convert_minor(row[key], rate) for key in money}
                    if "target" in converted:
                        converted["target"] = max(1, converted["target"])
                    if table == "paychecks":
                        converted["amount"] = max(1, converted["amount"])
                        remaining = converted["amount"]
                        for key in ("essentials", "savings", "other"):
                            converted[key] = min(converted[key], remaining)
                            remaining -= converted[key]
                    db.execute(f"UPDATE {table} SET {assignments} WHERE id=?",
                               (*converted.values(), row["id"]))
            db.execute("UPDATE transactions SET amount_minor = (SELECT amount FROM paychecks "
                       "JOIN linked_transactions ON CAST(id AS TEXT) = record WHERE transaction_id = transactions.id) "
                       "WHERE id IN (SELECT transaction_id FROM linked_transactions WHERE source = 'paychecks')")
            raw = db.execute("SELECT value FROM preferences WHERE key = 'challenge_amounts'").fetchone()
            weeks = json.loads(raw[0]) if raw else [week * 100 for week in range(1, 53)]
            db.executemany("INSERT OR REPLACE INTO preferences VALUES (?, ?)", (
                ("currency", json.dumps(new)),
                ("challenge_amounts", json.dumps([convert_minor(value, rate) for value in weeks])),
            ))

    def reset(self, month):
        with self.connect() as db:
            for table in (*FIELDS, "challenge"):
                db.execute(f"DELETE FROM {table}")
            self.seed(db, month)

    def snapshot(self):
        with self.connect() as db:
            db.execute("BEGIN")
            data = {table: [dict(row) for row in db.execute(f"SELECT * FROM {table}")]
                    for table in (*FIELDS, "bill_payments", "challenge", "linked_transactions")}
            data["preferences"] = {row["key"]: json.loads(row["value"]) for row in db.execute(
                "SELECT * FROM preferences WHERE key IN ('currency','language','bill_lead_days','custom_categories','challenge_amounts')"
            )}
        return data

    def restore(self, data):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            links = data.get("linked_transactions", [])
            removed = {row["transaction_id"] for row in links if row["source"] in ("meals", "groceries")}
            for table, fields in FIELDS.items():
                db.execute(f"DELETE FROM {table}")
                columns = ("id", *fields)
                slots = ",".join("?" for _ in columns)
                rows = data[table]
                for row in rows:
                    if table == "transactions" and row["id"] in removed:
                        continue
                    if type(row["id"]) is not int:
                        raise ValueError("Invalid record ID")
                    for field in fields:
                        value = row.get(field, "") if field == "deadline" else row[field]
                        if field in {"amount", "amount_minor", "target", "day", "essentials", "savings", "other"}:
                            if type(value) is not int or not 0 <= value <= 100_000_000_000:
                                raise ValueError("Invalid monetary amount or count")
                        elif not isinstance(value, str):
                            raise ValueError("Invalid text field")
                        elif field == "date":
                            if date.fromisoformat(value).isoformat() != value:
                                raise ValueError("Invalid date")
                        elif field in ("month", "deadline") and (value or field == "month"):
                            if date.fromisoformat(value + "-01").isoformat()[:7] != value:
                                raise ValueError("Invalid month")
                    db.execute(f"INSERT INTO {table} ({','.join(columns)}) VALUES ({slots})",
                               tuple(row.get(field, "") if field == "deadline" else row[field] for field in columns))
            db.execute("DELETE FROM bill_payments")
            db.execute("DELETE FROM challenge")
            db.executemany("INSERT INTO bill_payments VALUES (?,?)",
                           [(r["bill_id"], r["month"]) for r in data["bill_payments"]])
            db.executemany("INSERT INTO challenge VALUES (?)", [(r["week"],) for r in data["challenge"]])
            for link in links:
                if link["transaction_id"] in removed:
                    continue
                db.execute("INSERT INTO linked_transactions VALUES (?,?,?)",
                           (link["transaction_id"], link["source"], link["record"]))
            weeks = data["preferences"].get("challenge_amounts")
            if weeks is not None and (not isinstance(weeks, list) or len(weeks) != 52 or
                                     any(type(value) is not int or not 0 <= value <= 100_000_000_000 for value in weeks)):
                raise ValueError("Invalid weekly challenge amounts")
            names = data["preferences"].get("custom_categories", [])
            if not isinstance(names, list) or any(
                not isinstance(name, str) or not name.strip() or len(name) > 100 for name in names
            ):
                raise ValueError("Invalid transaction categories")
            for key, val in data["preferences"].items():
                if key in ("currency", "language", "bill_lead_days", "custom_categories", "challenge_amounts"):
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
                ("Workspace membership", 7031, 25),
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
