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
from .presets import PRESETS, is_preset, is_profile_kind, preset_kind
from .rates import CURRENCY_CODES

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
def _valid_currency(value):
    """A real supported currency code, or None (a hand-edited or
    legacy value such as "XXX" falls back to USD, B2)."""
    return value if isinstance(value, str) and value in CURRENCY_CODES else None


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
-- Multi-account profiles: each profile is a fully separate set of
-- books. profile_id 1 is the migrated default Personal profile
-- (the old single-profile data). Language and colour scheme stay
-- global preferences; currency lives on the profile.
CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    preset TEXT NOT NULL,
    currency TEXT NOT NULL,
    seed_transactions INTEGER NOT NULL DEFAULT 0,
    created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY,
    profile_id INTEGER NOT NULL DEFAULT 1,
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
    id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1, month TEXT NOT NULL, name TEXT NOT NULL COLLATE NOCASE,
    amount INTEGER NOT NULL CHECK(amount >= 0), UNIQUE(profile_id, month, name)
);
CREATE TABLE IF NOT EXISTS bills (
    id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0),
    day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 31)
);
CREATE TABLE IF NOT EXISTS bill_payments (
    profile_id INTEGER NOT NULL DEFAULT 1,
    bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
    month TEXT NOT NULL, PRIMARY KEY (profile_id, bill_id, month)
);
CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0),
    day INTEGER NOT NULL CHECK(day BETWEEN 1 AND 31)
);
CREATE TABLE IF NOT EXISTS paychecks (
    id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1, date TEXT NOT NULL, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount > 0),
    essentials INTEGER NOT NULL CHECK(essentials >= 0),
    savings INTEGER NOT NULL CHECK(savings >= 0),
    other INTEGER NOT NULL CHECK(other >= 0),
    CHECK(essentials + savings + other <= amount)
);
CREATE TABLE IF NOT EXISTS debts (
    id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0), target INTEGER NOT NULL CHECK(target > 0)
);
CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1, name TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK(amount >= 0), target INTEGER NOT NULL CHECK(target > 0)
);
CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount >= 0),
    type TEXT NOT NULL CHECK(type IN ('Asset', 'Liability'))
);
CREATE TABLE IF NOT EXISTS challenge (
    profile_id INTEGER NOT NULL DEFAULT 1,
    week INTEGER NOT NULL CHECK(week BETWEEN 1 AND 52),
    PRIMARY KEY (profile_id, week)
);
CREATE TABLE IF NOT EXISTS meals (
    id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1, date TEXT NOT NULL, name TEXT NOT NULL, slot TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS groceries (
    id INTEGER PRIMARY KEY, profile_id INTEGER NOT NULL DEFAULT 1, month TEXT NOT NULL, name TEXT NOT NULL,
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
        # Active profile: 1 (default Personal) until _initialise
        # resolves the stored active_profile_id.
        self.profile_id = 1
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
            # Every database has a default Personal profile (id 1):
            # a fresh database gets one, a migrated old database got
            # one from _migrate holding the old single-profile data.
            if not db.execute("SELECT 1 FROM profiles").fetchone():
                db.execute(
                    "INSERT INTO profiles VALUES (1, 'Personal', 'personal', "
                    "'personal', 'USD', 1, ?)",
                    (date.today().isoformat(),),
                )
            # NOTE: no explicit BEGIN IMMEDIATE here — connect() already
            # runs this whole block inside one transaction (committed
            # when the `with self.connect()` block exits), and _migrate
            # above performs DML that would make BEGIN fail with
            # "cannot start a transaction within a transaction".
            if not db.execute(
                "SELECT 1 FROM preferences WHERE key = 'initialized'"
            ).fetchone():
                self.seed(db, month or date.today().isoformat()[:7])
                db.execute("INSERT INTO preferences VALUES ('initialized', 'true')")
            # Resolve the active profile: a corrupt or hand-edited
            # active_profile_id falls back to profile 1, never a crash.
            active = 1
            row = db.execute(
                "SELECT value FROM preferences WHERE key = 'active_profile_id'"
            ).fetchone()
            if row:
                try:
                    candidate = json.loads(row["value"])
                except (json.JSONDecodeError, ValueError):
                    candidate = None
                if (
                    isinstance(candidate, int)
                    and not isinstance(candidate, bool)
                    and db.execute(
                        "SELECT 1 FROM profiles WHERE id = ?", (candidate,)
                    ).fetchone()
                ):
                    active = candidate
            self.profile_id = active

    @staticmethod
    def _migrate(db):
        """Bring an existing database up to the current schema."""
        cols = {
            row[1] for row in db.execute("PRAGMA table_info(transactions)")
        }
        if "amount_original" not in cols:
            db.execute("ALTER TABLE transactions ADD COLUMN amount_original REAL")
        # Profiles migration (old single-profile databases): the
        # transactions table gains profile_id last, so its presence
        # means this already ran. All existing rows become profile 1
        # (the default Personal profile) via the DEFAULT 1, and the
        # old global 'currency' preference becomes that profile's
        # currency — no data is ever dropped or re-seeded here.
        cols = {
            row[1] for row in db.execute("PRAGMA table_info(transactions)")
        }
        if "profile_id" in cols:
            return
        currency = "USD"
        row = db.execute(
            "SELECT value FROM preferences WHERE key = 'currency'"
        ).fetchone()
        if row:
            try:
                candidate = json.loads(row["value"])
            except (json.JSONDecodeError, ValueError):
                candidate = None
            if _valid_currency(candidate) is not None:
                currency = candidate
        db.execute("DELETE FROM preferences WHERE key = 'currency'")
        db.execute(
            "INSERT INTO profiles VALUES (1, 'Personal', 'personal', "
            "'personal', ?, 1, ?)",
            (currency, date.today().isoformat()),
        )
        for table in FIELDS:
            table_cols = {
                row[1] for row in db.execute(f"PRAGMA table_info({table})")
            }
            if "profile_id" not in table_cols:
                db.execute(
                    f"ALTER TABLE {table} ADD COLUMN "
                    "profile_id INTEGER NOT NULL DEFAULT 1"
                )
        # budgets' UNIQUE(month, name) was global across profiles:
        # rebuild it as UNIQUE(profile_id, month, name) so two
        # profiles may both have e.g. a "Groceries" budget.
        budgets_sql = db.execute(
            "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'budgets'"
        ).fetchone()
        if budgets_sql and "UNIQUE(profile_id, month, name)" not in (budgets_sql[0] or ""):
            db.execute(
                "CREATE TABLE budgets_new (id INTEGER PRIMARY KEY, "
                "profile_id INTEGER NOT NULL DEFAULT 1, month TEXT NOT NULL, "
                "name TEXT NOT NULL COLLATE NOCASE, "
                "amount INTEGER NOT NULL CHECK(amount >= 0), "
                "UNIQUE(profile_id, month, name))"
            )
            db.execute(
                "INSERT INTO budgets_new (id, profile_id, month, name, amount) "
                "SELECT id, profile_id, month, name, amount FROM budgets"
            )
            db.execute("DROP TABLE budgets")
            db.execute("ALTER TABLE budgets_new RENAME TO budgets")
        # challenge and bill_payments need composite primary keys
        # (profile_id, week) / (profile_id, bill_id, month): rebuild
        # them, carrying the old rows over as profile 1.
        challenge_cols = {
            row[1] for row in db.execute("PRAGMA table_info(challenge)")
        }
        if "profile_id" not in challenge_cols:
            db.execute(
                "CREATE TABLE challenge_new (profile_id INTEGER NOT NULL "
                "DEFAULT 1, week INTEGER NOT NULL "
                "CHECK(week BETWEEN 1 AND 52), "
                "PRIMARY KEY (profile_id, week))"
            )
            db.execute(
                "INSERT INTO challenge_new (profile_id, week) "
                "SELECT 1, week FROM challenge"
            )
            db.execute("DROP TABLE challenge")
            db.execute("ALTER TABLE challenge_new RENAME TO challenge")
        payments_cols = {
            row[1] for row in db.execute("PRAGMA table_info(bill_payments)")
        }
        if "profile_id" not in payments_cols:
            db.execute(
                "CREATE TABLE bill_payments_new (profile_id INTEGER NOT NULL "
                "DEFAULT 1, bill_id INTEGER NOT NULL REFERENCES bills(id) "
                "ON DELETE CASCADE, month TEXT NOT NULL, "
                "PRIMARY KEY (profile_id, bill_id, month))"
            )
            db.execute(
                "INSERT INTO bill_payments_new (profile_id, bill_id, month) "
                "SELECT 1, bill_id, month FROM bill_payments"
            )
            db.execute("DROP TABLE bill_payments")
            db.execute(
                "ALTER TABLE bill_payments_new RENAME TO bill_payments"
            )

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
        # Compatibility alias: currency used to be a global
        # preference; it now lives on the active profile. Reading and
        # writing the old key still works (and keeps the older tests
        # and any hand-edited preference meaningful).
        if key == "currency":
            profile = self.get_profile(self.profile_id)
            return profile["currency"] if profile else default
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
        if key == "currency":
            # Legacy alias: write to the active profile's currency.
            # An invalid code falls back to USD (B2 behaviour).
            self.set_profile_currency(
                self.profile_id, _valid_currency(value) or "USD"
            )
            return
        with self.connect() as db:
            db.execute(
                "INSERT OR REPLACE INTO preferences VALUES (?, ?)",
                (key, json.dumps(value)),
            )

    def rows(self, table, month=None):
        cols = FIELDS[table]
        month_col = "month" if "month" in cols else "date" if "date" in cols else None
        # Every read is scoped to the active profile: switching
        # profiles can never leak another profile's books.
        conditions = ["profile_id = ?"]
        params = [self.profile_id]
        if month and month_col:
            conditions.append(f"substr({month_col}, 1, 7) = ?")
            params.append(month)
        clause = "WHERE " + " AND ".join(conditions)
        order = "date DESC, id DESC" if "date" in cols else "id"
        with self.connect() as db:
            raw = [
                dict(row)
                for row in db.execute(
                    f"SELECT * FROM {table} {clause} ORDER BY {order}",
                    tuple(params),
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
                # profile_id is internal scoping, not app data: keep
                # the row shape identical to before profiles existed.
                fixed.pop("profile_id", None)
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
    def insert(db, table, rows, profile_id=1):
        fields = ("profile_id", *FIELDS[table])
        values = ",".join("?" for _ in fields)
        db.executemany(
            f"INSERT INTO {table} ({','.join(fields)}) VALUES ({values})",
            [(profile_id, *row) for row in rows],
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
                columns = ",".join(["profile_id", *fields])
                placeholders = ",".join("?" for _ in ["profile_id", *fields])
                db.execute(
                    f"INSERT INTO {table} ({columns}) VALUES ({placeholders})",
                    (self.profile_id, *params),
                )
            else:
                if table == "budgets":
                    old = db.execute(
                        "SELECT name, month FROM budgets "
                        "WHERE id = ? AND profile_id = ?",
                        (ident, self.profile_id),
                    ).fetchone()
                    if old and old["name"] != values["name"]:
                        db.execute(
                            "UPDATE transactions SET category = ? WHERE type = 'Expense' "
                            "AND profile_id = ? "
                            "AND substr(date, 1, 7) = ? AND (CASE WHEN category = '' THEN 'Uncategorized' ELSE category END) = ?",
                            (values["name"], self.profile_id, old["month"], old["name"]),
                        )
                updates = ",".join(f"{field} = ?" for field in fields)
                db.execute(
                    f"UPDATE {table} SET {updates} WHERE id = ? AND profile_id = ?",
                    (*params, ident, self.profile_id),
                )

    def delete(self, table, ident):
        FIELDS[table]  # Only registered tables may be interpolated.
        with self.connect() as db:
            db.execute(
                f"DELETE FROM {table} WHERE id = ? AND profile_id = ?",
                (ident, self.profile_id),
            )

    def paid(self):
        with self.connect() as db:
            return {
                (row["bill_id"], row["month"])
                for row in db.execute(
                    "SELECT * FROM bill_payments WHERE profile_id = ?",
                    (self.profile_id,),
                )
            }

    def toggle_bill(self, ident, month):
        with self.connect() as db:
            if not db.execute(
                "DELETE FROM bill_payments WHERE profile_id = ? "
                "AND bill_id = ? AND month = ?",
                (self.profile_id, ident, month),
            ).rowcount:
                db.execute(
                    "INSERT INTO bill_payments VALUES (?, ?, ?)",
                    (self.profile_id, ident, month),
                )

    def weeks(self):
        with self.connect() as db:
            return {
                row["week"]
                for row in db.execute(
                    "SELECT week FROM challenge WHERE profile_id = ?",
                    (self.profile_id,),
                )
            }

    def toggle_week(self, week):
        with self.connect() as db:
            if not db.execute(
                "DELETE FROM challenge WHERE profile_id = ? AND week = ?",
                (self.profile_id, week),
            ).rowcount:
                db.execute(
                    "INSERT INTO challenge VALUES (?, ?)",
                    (self.profile_id, week),
                )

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
                    f"UPDATE {table} SET amount = amount + ? "
                    "WHERE id = ? AND profile_id = ? AND amount + ? >= 0",
                    (signed_cents, ident, self.profile_id, signed_cents),
                ).rowcount
            )

    def reset(self, month):
        # A bad month used to seed rows dated "bad-01", which then
        # matched no month filter and vanished from every view (R3-12).
        if _valid_month(month) is None:
            raise ValueError(f"Invalid month: {month!r}")
        # Reset is per-profile: only the active profile's books are
        # cleared and re-seeded, never any other profile's.
        profile = self.get_profile(self.profile_id)
        with self.connect() as db:
            for table in (*FIELDS, "challenge", "bill_payments"):
                db.execute(
                    f"DELETE FROM {table} WHERE profile_id = ?",
                    (self.profile_id,),
                )
            if profile and profile["seed_transactions"]:
                self.seed(db, month, self.profile_id)
            elif profile:
                self.seed_preset(db, month, profile["preset"], self.profile_id)
            else:
                self.seed(db, month, self.profile_id)

    def seed(self, db, month, profile_id=1):
        """Seed the default Personal profile: demo transactions plus
        the Personal preset structure (budgets, bills, ...)."""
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
            profile_id,
        )
        self.seed_preset(db, month, "personal", profile_id)

    def seed_preset(self, db, month, preset, profile_id):
        """Seed one preset's STRUCTURE (budgets, bills, goals, ...) —
        no transactions — into a profile. One preset = one dict in
        src/presets.py; this only writes its rows."""
        if _valid_month(month) is None:
            raise ValueError(f"Invalid month: {month!r}")
        data = PRESETS.get(preset) if is_preset(preset) else None
        if data is None:
            data = PRESETS["blank"]
        d = lambda day: f"{month}-{day:02}"
        self.insert(
            db, "budgets",
            [(month, name, amount) for name, amount in data["budgets"]],
            profile_id,
        )
        self.insert(
            db, "bills",
            [(name, amount, day) for name, amount, day in data["bills"]],
            profile_id,
        )
        self.insert(
            db, "subscriptions",
            [(name, amount, day) for name, amount, day in data["subscriptions"]],
            profile_id,
        )
        self.insert(
            db, "paychecks",
            [
                (d(day), name, amount, essentials, savings, other)
                for day, name, amount, essentials, savings, other
                in data["paychecks"]
            ],
            profile_id,
        )
        self.insert(db, "debts", list(data["debts"]), profile_id)
        self.insert(db, "goals", list(data["goals"]), profile_id)
        self.insert(db, "accounts", list(data["accounts"]), profile_id)
        self.insert(
            db, "meals",
            [(d(day), name, slot) for day, name, slot in data["meals"]],
            profile_id,
        )
        self.insert(
            db, "groceries",
            [(month, name, amount, qty, 0) for name, amount, qty in data["groceries"]],
            profile_id,
        )
        # 52-week challenge: the Personal preset pre-marks the first
        # 20 weeks, like the TypeScript app. Target stays $1,378
        # (sum of weeks 1..52).
        if data["challenge_weeks"]:
            db.executemany(
                "INSERT INTO challenge VALUES (?, ?)",
                [(profile_id, week) for week in data["challenge_weeks"]],
            )

    # ---- Profiles ----

    def list_profiles(self):
        """All profiles, sanitised: a corrupt or hand-edited row falls
        back to safe values instead of crashing startup."""
        with self.connect() as db:
            rows = db.execute("SELECT * FROM profiles ORDER BY id").fetchall()
        profiles = []
        for row in rows:
            currency = _valid_currency(row["currency"]) or "USD"
            profiles.append(
                {
                    "id": row["id"],
                    "name": row["name"] if isinstance(row["name"], str) and row["name"].strip() else "Profile",
                    "kind": row["kind"] if is_profile_kind(row["kind"]) else "custom",
                    "preset": row["preset"] if is_preset(row["preset"]) else "blank",
                    "currency": currency,
                    "seed_transactions": bool(row["seed_transactions"]),
                    "created": row["created"],
                }
            )
        return profiles

    def get_profile(self, profile_id):
        if not isinstance(profile_id, int) or isinstance(profile_id, bool):
            return None
        for profile in self.list_profiles():
            if profile["id"] == profile_id:
                return profile
        return None

    def set_profile(self, profile_id):
        """Switch the active profile. Returns False when the id does
        not exist (the active profile is left unchanged)."""
        profile = self.get_profile(profile_id)
        if profile is None:
            return False
        self.profile_id = profile["id"]
        with self.connect() as db:
            db.execute(
                "INSERT OR REPLACE INTO preferences VALUES ('active_profile_id', ?)",
                (json.dumps(profile["id"]),),
            )
        return True

    def create_profile(self, name, kind, preset, currency, month=None):
        """Create a profile seeded from a preset and switch to it.
        Returns the new profile dict."""
        preset = preset if is_preset(preset) else "blank"
        kind = kind if is_profile_kind(kind) else preset_kind(preset)
        currency = _valid_currency(currency) or "USD"
        name = name.strip() if isinstance(name, str) else ""
        if not name:
            name = "Profile"
        month = month or date.today().isoformat()[:7]
        if _valid_month(month) is None:
            raise ValueError(f"Invalid month: {month!r}")
        with self.connect() as db:
            cursor = db.execute(
                "INSERT INTO profiles (name, kind, preset, currency, "
                "seed_transactions, created) VALUES (?, ?, ?, ?, 0, ?)",
                (name, kind, preset, currency, date.today().isoformat()),
            )
            profile_id = cursor.lastrowid
            self.seed_preset(db, month, preset, profile_id)
        self.set_profile(profile_id)
        return self.get_profile(profile_id)

    def rename_profile(self, profile_id, name):
        if not isinstance(name, str) or not name.strip():
            return False
        if self.get_profile(profile_id) is None:
            return False
        with self.connect() as db:
            db.execute(
                "UPDATE profiles SET name = ? WHERE id = ?",
                (name.strip(), profile_id),
            )
        return True

    def delete_profile(self, profile_id):
        """Delete a profile and all of its books. Refuses the last
        profile and unknown ids (returns False); on success the
        active profile falls back to the first remaining one."""
        profiles = self.list_profiles()
        if len(profiles) <= 1:
            return False
        if not any(p["id"] == profile_id for p in profiles):
            return False
        with self.connect() as db:
            for table in (*FIELDS, "challenge", "bill_payments"):
                db.execute(
                    f"DELETE FROM {table} WHERE profile_id = ?",
                    (profile_id,),
                )
            db.execute("DELETE FROM profiles WHERE id = ?", (profile_id,))
        if self.profile_id == profile_id:
            remaining = self.list_profiles()
            if remaining:
                self.set_profile(remaining[0]["id"])
        return True

    def set_profile_currency(self, profile_id, currency):
        if _valid_currency(currency) is None:
            return False
        if self.get_profile(profile_id) is None:
            return False
        with self.connect() as db:
            db.execute(
                "UPDATE profiles SET currency = ? WHERE id = ?",
                (currency, profile_id),
            )
        return True
