"""SQLite repository. Monetary calculations use integer cents."""

from contextlib import contextmanager
from datetime import date, datetime
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
import csv
import io
import json
import os
import re
import sqlite3
import sys

from .applog import log_exception

# Columns for the CSV export (same clean schema as the TypeScript app):
# amount_usd is derived from the integer-cent storage, so the export is
# always consistent with the totals shown in the app.
CSV_COLUMNS = (
    "date",
    "amount_usd",
    "currency",
    "exchange_rate",
    "category",
    "payment_method",
    "type",
    "description",
)

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _valid_date(value):
    """Strict real-calendar YYYY-MM-DD date, or None if invalid."""
    if not isinstance(value, str) or not _DATE_RE.match(value):
        return None
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        return None
    return parsed if 1000 <= parsed.year <= 9998 else None


_TEXT_FIELDS = {
    "date", "currency", "category", "payment_method", "type",
    "description", "month", "name", "slot",
}
_INT_FIELDS = {
    "amount", "target", "essentials", "savings", "other", "day", "qty",
    "bought",
}


def _validate_values(values):
    """Reject Python objects SQLite cannot bind (lists, dicts, a Decimal
    in a text column, ...) with a ValueError at the DB layer, instead of
    letting sqlite3 raise ProgrammingError from deep inside a save."""
    for field, value in values.items():
        if field in _TEXT_FIELDS:
            if not isinstance(value, str):
                raise ValueError(
                    f"{field} must be text, got {type(value).__name__}"
                )
        elif field in _INT_FIELDS:
            if isinstance(value, bool):
                raise ValueError(f"{field} must be an integer, got {value!r}")
            if isinstance(value, Decimal):
                if value == value.to_integral_value():
                    values[field] = int(value)
                else:
                    raise ValueError(
                        f"{field} must be an integer, got {value!r}"
                    )
            elif isinstance(value, float):
                if value.is_integer():
                    values[field] = int(value)
                else:
                    raise ValueError(
                        f"{field} must be an integer, got {value!r}"
                    )
            elif not isinstance(value, int):
                raise ValueError(
                    f"{field} must be an integer, got {type(value).__name__}"
                )
        elif field == "exchange_rate":
            if isinstance(value, bool) or not isinstance(
                value, (int, float, Decimal)
            ):
                raise ValueError(
                    f"exchange_rate must be a number, got {type(value).__name__}"
                )
            rate = Decimal(str(value))
            if not rate.is_finite() or rate <= 0:
                raise ValueError(
                    f"exchange_rate must be positive, got {value!r}"
                )
            values[field] = float(rate)


def _int_cents(value):
    """Coerce a money amount to integer USD cents (half-up rounding).

    The transactions table stores integer cents; a float such as 10.5
    would otherwise be stored as REAL 10.5 by SQLite type affinity and
    break the integer-cents invariant the whole app relies on (B7)."""
    if isinstance(value, bool):
        raise ValueError("amount_usd_cents must be a number of cents")
    if isinstance(value, int):
        return value
    if isinstance(value, (float, Decimal)):
        return int(
            Decimal(str(value)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        )
    raise ValueError("amount_usd_cents must be a number of cents")

FIELDS = {
    "transactions": (
        "date",
        "amount_usd_cents",
        "currency",
        "exchange_rate",
        "category",
        "payment_method",
        "type",
        "description",
    ),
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
    amount_usd_cents INTEGER NOT NULL CHECK(amount_usd_cents >= 0),
    amount_usd REAL GENERATED ALWAYS AS (amount_usd_cents / 100.0) VIRTUAL,
    -- Original amount as entered, in the entry currency (B9). USD cents
    -- alone lose precision for low-value currencies (1 USD cent = 2.76
    -- PKR): PKR 123.45 stored as 45¢ displays back as PKR 124.32.
    -- Totals still use amount_usd_cents; the original is display only.
    amount_original REAL,
    currency TEXT NOT NULL CHECK(length(currency) = 3),
    exchange_rate REAL NOT NULL CHECK(exchange_rate > 0),
    category TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('Income', 'Expense')),
    description TEXT NOT NULL CHECK(length(trim(description)) > 0)
);
CREATE INDEX IF NOT EXISTS transactions_date ON transactions(date);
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
    if path := os.environ.get("FLET_APP_STORAGE_DATA"):
        return Path(path) / "budget.sqlite3"
    if sys.platform == "win32":
        root = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local")
    elif sys.platform == "darwin":
        root = Path.home() / "Library" / "Application Support"
    else:
        root = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    return root / "monthly-budget-planner-native" / "budget.sqlite3"


class Database:
    def __init__(self, path=None, month=None):
        self.path = Path(path or default_path())
        self.path.parent.mkdir(parents=True, exist_ok=True)
        try:
            self._initialise(month)
        except sqlite3.DatabaseError as exc:
            # Corrupt database file (truncated write, bad disk, random
            # bytes): keep a timestamped backup and start fresh with
            # seeded demo data instead of never starting at all.
            backup = self._backup_corrupt_file()
            log_exception(exc, "corrupt database recovered", self.path)
            if backup is not None:
                log_exception(
                    RuntimeError(f"corrupt file moved to {backup}"),
                    "corrupt database backup",
                    self.path,
                )
            self._initialise(month)

    def _initialise(self, month):
        with self.connect() as db:
            db.executescript(SCHEMA)
            self._migrate(db)
            db.execute("BEGIN IMMEDIATE")
            if not db.execute(
                "SELECT 1 FROM preferences WHERE key = 'initialized'"
            ).fetchone():
                self.seed(db, month or date.today().isoformat()[:7])
                db.execute("INSERT INTO preferences VALUES ('initialized', 'true')")

    @staticmethod
    def _migrate(db):
        """Bring an existing database up to the current schema."""
        cols = {
            row[1] for row in db.execute("PRAGMA table_info(transactions)")
        }
        if "amount_original" not in cols:
            db.execute("ALTER TABLE transactions ADD COLUMN amount_original REAL")

    def _backup_corrupt_file(self):
        """Move the corrupt database file aside; return its new path."""
        if not self.path.is_file():
            return None
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        backup = self.path.with_name(f"{self.path.name}.corrupt-{stamp}")
        try:
            os.replace(self.path, backup)
            return backup
        except OSError:
            return None

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        # A database file deleted mid-run (or a fresh file with no
        # tables) would otherwise make every query fail with "no such
        # table": recreate the schema instead of crashing.
        row = db.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' "
            "AND name = 'transactions'"
        ).fetchone()
        if row is None:
            db.executescript(SCHEMA)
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
        if not row:
            return default
        try:
            return json.loads(row["value"])
        except (json.JSONDecodeError, ValueError):
            # Corrupt / hand-edited preference: fall back to the default
            # instead of crashing startup (B2).
            return default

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

    def export_transactions_csv(self, month=None):
        """Transactions as CSV text, with a UTF-8 BOM so Excel opens
        Arabic/Urdu descriptions correctly.

        Columns: date, amount_usd, currency, exchange_rate, category,
        payment_method, type, description — the same clean schema as
        the TypeScript app, so the file feeds the data-science
        portfolio story directly. Amounts come from the integer-cent
        storage, so the export always agrees with the in-app totals.
        """
        buffer = io.StringIO(newline="")
        buffer.write("\ufeff")
        writer = csv.writer(buffer)
        writer.writerow(CSV_COLUMNS)
        for row in self.rows("transactions", month):
            writer.writerow(
                [
                    row["date"],
                    f"{Decimal(row['amount_usd_cents']) / 100:.2f}",
                    row["currency"],
                    row["exchange_rate"],
                    row["category"],
                    row["payment_method"],
                    row["type"],
                    row["description"],
                ]
            )
        return buffer.getvalue()

    @staticmethod
    def insert(db, table, rows):
        fields = FIELDS[table]
        values = ",".join("?" for _ in fields)
        db.executemany(
            f"INSERT INTO {table} ({','.join(fields)}) VALUES ({values})", rows
        )

    def save(self, table, values, ident=None):
        fields = list(FIELDS[table])
        values = dict(values)
        if "amount_usd_cents" in fields:
            values["amount_usd_cents"] = _int_cents(values["amount_usd_cents"])
        if table == "transactions":
            # Original amount as entered (B9): validate and keep it
            # alongside the USD cents; it is display-only, totals are
            # unaffected. Absent (seed data, old rows) means NULL.
            original = values.get("amount_original")
            if original is not None:
                if isinstance(original, bool) or not isinstance(
                    original, (int, float, Decimal)
                ):
                    raise ValueError(
                        f"Invalid original amount: {original!r}"
                    )
                amount = Decimal(str(original))
                if not amount.is_finite() or amount < 0:
                    raise ValueError(
                        f"Invalid original amount: {original!r}"
                    )
                values["amount_original"] = float(amount)
        if "date" in fields:
            # Real calendar date only: "2026-13-01", "2026-02-30" and
            # "not-a-date" are rejected instead of stored silently (B11).
            parsed = _valid_date(values["date"])
            if parsed is None:
                raise ValueError(f"Invalid date: {values['date']!r}")
            values["date"] = parsed.isoformat()
        _validate_values(values)
        params = tuple(values[field] for field in fields)
        if table == "transactions":
            fields.append("amount_original")
            params = (*params, values.get("amount_original"))
        with self.connect() as db:
            if ident is None:
                columns = ",".join(fields)
                placeholders = ",".join("?" for _ in fields)
                db.execute(
                    f"INSERT INTO {table} ({columns}) VALUES ({placeholders})",
                    params,
                )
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
            for table in (*FIELDS, "challenge", "bill_payments"):
                db.execute(f"DELETE FROM {table}")
            self.seed(db, month)

    def seed(self, db, month):
        d = lambda day: f"{month}-{day:02}"
        self.insert(
            db,
            "transactions",
            [
                (d(day), amount, "USD", 1.0, category, method, kind, name)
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
        # 52-week challenge: pre-mark the first 20 weeks, like the
        # TypeScript app. Target stays $1,378 (sum of weeks 1..52).
        db.executemany(
            "INSERT INTO challenge VALUES (?)", [(week,) for week in range(1, 21)]
        )
