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
_MONTH_RE = re.compile(r"^(\d{4})-(\d{2})$")

# SQLite INTEGER columns are 64-bit: a larger Python int raises
# OverflowError deep inside sqlite3 instead of a clean ValueError (R3-6).
INT64_MIN = -(2**63)
INT64_MAX = 2**63 - 1

# Sanity bounds for values that are meaningless at personal-budget
# scale but used to be accepted silently (R3-10): the largest real
# per-USD exchange rate is well under 10^7, and no personal entry is
# over a trillion units of any currency.
MAX_EXCHANGE_RATE = 10**7
MAX_ORIGINAL_AMOUNT = Decimal("1000000000000")


def _valid_month(value):
    """Strict YYYY-MM with year 1000-9998, or None if invalid."""
    if not isinstance(value, str):
        return None
    match = _MONTH_RE.match(value)
    if not match:
        return None
    year, number = int(match.group(1)), int(match.group(2))
    return value if 1000 <= year <= 9998 and 1 <= number <= 12 else None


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
            # SQLite INTEGER is 64-bit: a bigger Python int used to
            # raise OverflowError from deep inside sqlite3 (R3-6).
            if not INT64_MIN <= values[field] <= INT64_MAX:
                raise ValueError(
                    f"{field} is out of range: {values[field]!r}"
                )
        elif field == "exchange_rate":
            if isinstance(value, bool) or not isinstance(
                value, (int, float, Decimal)
            ):
                raise ValueError(
                    f"exchange_rate must be a number, got {type(value).__name__}"
                )
            rate = Decimal(str(value))
            if not rate.is_finite() or not 0 < rate <= MAX_EXCHANGE_RATE:
                raise ValueError(
                    f"exchange_rate must be positive, got {value!r}"
                )
            values[field] = float(rate)


def _coerce_int(value):
    """An integer field from the database: int, an integral float, or
    a string of digits. Anything else is unparseable -> None."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if INT64_MIN <= value <= INT64_MAX else None
    if isinstance(value, float) and value.is_integer():
        return int(value) if INT64_MIN <= value <= INT64_MAX else None
    if isinstance(value, str) and value.strip().lstrip("+-").isdigit():
        try:
            number = int(value)
        except ValueError:
            return None
        return number if INT64_MIN <= number <= INT64_MAX else None
    return None


def _sanitize_row(table, row):
    """Repair or reject one row read back from the database.

    The app's own save() path can no longer write bad data, but a
    hand-edited or legacy database can hold it: SQLite type affinity
    lets TEXT land in an INTEGER column (CHECKs compare text as
    greater than any number, so they do not stop it), and one bad row
    used to crash the whole dashboard with TypeError (R3-4). Rows
    that cannot be repaired are skipped and logged instead of
    crashing the app; repairable values (an integral float, a digit
    string) are coerced. Returns the cleaned dict, or None to skip.
    """
    row = dict(row)
    fields = FIELDS[table]
    if "amount_usd_cents" in fields:
        cents = _coerce_int(row.get("amount_usd_cents"))
        if cents is None or cents < 0:
            return None
        row["amount_usd_cents"] = cents
    if "amount_original" in row:
        original = row["amount_original"]
        if original is not None:
            if isinstance(original, bool) or not isinstance(
                original, (int, float)
            ):
                row["amount_original"] = None
            else:
                try:
                    amount = Decimal(str(original))
                except (ValueError, ArithmeticError):
                    row["amount_original"] = None
                else:
                    row["amount_original"] = (
                        float(amount)
                        if amount.is_finite() and 0 <= amount <= MAX_ORIGINAL_AMOUNT
                        else None
                    )
    if "exchange_rate" in fields:
        rate = row.get("exchange_rate")
        if (
            isinstance(rate, bool)
            or not isinstance(rate, (int, float))
            or not 0 < rate <= MAX_EXCHANGE_RATE
            or rate != rate  # NaN
            or rate in (float("inf"), float("-inf"))
        ):
            return None
    if "date" in fields and _valid_date(row.get("date")) is None:
        return None
    if "month" in fields and _valid_month(row.get("month")) is None:
        return None
    if "type" in fields and row.get("type") not in ("Income", "Expense"):
        return None
    if "currency" in fields:
        currency = row.get("currency")
        if not isinstance(currency, str) or len(currency) != 3:
            return None
    for field in _INT_FIELDS & set(fields):
        coerced = _coerce_int(row.get(field))
        if coerced is None:
            return None
        row[field] = coerced
    if "day" in fields and not 1 <= row["day"] <= 31:
        return None
    if "bought" in fields and row["bought"] not in (0, 1):
        return None
    return row


def _int_cents(value):
    """Coerce a money amount to integer USD cents (half-up rounding).

    The transactions table stores integer cents; a float such as 10.5
    would otherwise be stored as REAL 10.5 by SQLite type affinity and
    break the integer-cents invariant the whole app relies on (B7)."""
    if isinstance(value, bool):
        raise ValueError("amount_usd_cents must be a number of cents")
    if isinstance(value, int):
        result = value
    elif isinstance(value, (float, Decimal)):
        result = int(
            Decimal(str(value)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        )
    else:
        raise ValueError("amount_usd_cents must be a number of cents")
    # SQLite INTEGER is 64-bit: 2**63 used to raise OverflowError from
    # deep inside sqlite3 instead of a clean ValueError (R3-6).
    if not INT64_MIN <= result <= INT64_MAX:
        raise ValueError(f"amount_usd_cents is out of range: {value!r}")
    return result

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
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            # The parent directory cannot be created (e.g. it is a
            # file): log and re-raise the original error (R3-3).
            log_exception(exc, "cannot create database directory", self.path)
            raise
        try:
            self._initialise(month)
        except sqlite3.OperationalError as exc:
            # The database cannot be opened/written (locked, disk
            # full, path is a directory, symlink to /dev/null, ...).
            # NOTE: OperationalError is a subclass of DatabaseError,
            # so it must be caught first: a locked or unwritable file
            # is NOT corrupt, and the old code backed it up (moved it
            # aside) and re-seeded a fresh database — data loss (R3-3).
            # Log and re-raise the original error instead.
            log_exception(exc, "cannot open database", self.path)
            raise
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
        try:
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
            with db:
                yield db
        finally:
            # The whole setup runs inside try/finally on purpose: the
            # sqlite_master check above raises DatabaseError for a
            # corrupt file BEFORE the first yield, and without this the
            # connection was never closed — it stayed open (held alive
            # by the exception's traceback) while __init__ tried to
            # back the corrupt file up with os.replace(). On POSIX a
            # rename works with open handles, so recovery succeeded
            # there; on Windows os.replace fails on an in-use file, the
            # backup silently returned None, and the app re-initialised
            # the same corrupt file and crashed on startup forever.
            # Closing here makes corrupt-database recovery work on
            # Windows too (R3-3 follow-up, Windows run 2).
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
            raw = [
                dict(row)
                for row in db.execute(
                    f"SELECT * FROM {table} {clause} ORDER BY {order}",
                    (month,) if clause else (),
                )
            ]
        # Drop (and log) rows a hand-edited or legacy database holds
        # that the app cannot use, instead of crashing on them (R3-4).
        cleaned = []
        for row in raw:
            fixed = _sanitize_row(table, row)
            if fixed is None:
                log_exception(
                    ValueError(f"unusable row data: {row!r}"[:300]),
                    f"skipping corrupt {table} row {row.get('id')}",
                    self.path,
                )
            else:
                cleaned.append(fixed)
        return cleaned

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
                if (
                    not amount.is_finite()
                    or amount < 0
                    or amount > MAX_ORIGINAL_AMOUNT
                ):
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
        if "month" in fields:
            # A bad month ("bad", "2026-13") used to be stored and the
            # row then vanished from every month-filtered view (R3-10).
            if _valid_month(values["month"]) is None:
                raise ValueError(f"Invalid month: {values['month']!r}")
        if "name" in fields:
            # The editor already rejects blank names; the DB layer
            # used to accept them, leaving blank rows (R3-10).
            if not isinstance(values["name"], str) or not values["name"].strip():
                raise ValueError("Name must not be blank")
        if "payment_method" in fields:
            if (
                not isinstance(values["payment_method"], str)
                or not values["payment_method"].strip()
            ):
                raise ValueError("Payment method must not be blank")
        if table == "meals" and values.get("slot") not in (
            "Breakfast",
            "Lunch",
            "Dinner",
            "Snack",
        ):
            raise ValueError(f"Invalid meal slot: {values.get('slot')!r}")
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
        # A float used to be stored as REAL in the INTEGER column,
        # breaking the integer-cents invariant (R3-14); a huge int
        # used to raise OverflowError from sqlite3 (R3-6).
        if (
            isinstance(signed_cents, bool)
            or not isinstance(signed_cents, int)
            or not INT64_MIN <= signed_cents <= INT64_MAX
        ):
            raise ValueError(
                f"signed_cents must be an integer: {signed_cents!r}"
            )
        with self.connect() as db:
            return bool(
                db.execute(
                    f"UPDATE {table} SET amount = amount + ? WHERE id = ? AND amount + ? >= 0",
                    (signed_cents, ident, signed_cents),
                ).rowcount
            )

    def reset(self, month):
        # A bad month used to seed rows dated "bad-01", which then
        # matched no month filter and vanished from every view (R3-12).
        if _valid_month(month) is None:
            raise ValueError(f"Invalid month: {month!r}")
        with self.connect() as db:
            for table in (*FIELDS, "challenge", "bill_payments"):
                db.execute(f"DELETE FROM {table}")
            self.seed(db, month)

    def seed(self, db, month):
        if _valid_month(month) is None:
            raise ValueError(f"Invalid month: {month!r}")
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
