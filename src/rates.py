"""USD exchange-rate quotes and an hourly SQLite-backed refresh cooldown."""

from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from math import isfinite
from time import time
import json
import requests
import sqlite3

PRIMARY = "https://open.er-api.com/v6/latest/USD"
FALLBACK = "https://api.frankfurter.app/latest?from=USD"
SOURCES = [(PRIMARY, "ExchangeRate-API"), (FALLBACK, "Frankfurter")]
FIXED = {
    "USD": 1,
    "EUR": 0.86,
    "GBP": 0.75,
    "PKR": 280,
    "INR": 88,
    "AED": 3.6725,
    "CAD": 1.38,
    "AUD": 1.53,
    "JPY": 150,
    "CNY": 7.1,
    "SAR": 3.75,
    "TRY": 42,
    "BDT": 122,
    "NGN": 1460,
    "KES": 129,
}
HOUR = 3600
KEY = "exchange_rates"


def cents_from(value, rate):
    result = Decimal(value) / Decimal(str(rate)) * 100
    if not result.is_finite() or not 0 <= result <= 100_000_000_000:
        raise ValueError("Invalid amount")
    return int(result.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def display_value(cents, rate):
    return Decimal(cents) * Decimal(str(rate)) / 100


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _valid_quote(quote):
    """A stored quote is only usable if it is a dict with a numeric
    positive rate and a numeric timestamp. Anything else is treated as
    corrupt and falls back to the fixed rates (see B1). The timestamp
    must also be in a sane range: a huge stored value used to reach
    datetime.fromtimestamp() and raise OSError, crashing startup (R3-1)."""
    return (
        isinstance(quote, dict)
        and _is_number(quote.get("rate"))
        and quote["rate"] > 0
        and _is_number(quote.get("updated"))
        and 0 <= quote["updated"] <= 4102444800  # 1970-01-01 .. 2100-01-01
    )


class Rates:
    def __init__(self, database):
        self.database = database

    def state(self):
        state = self.database.setting(KEY, {})
        return state if isinstance(state, dict) else {}

    def quote(self, currency):
        state = self.state()
        quotes = state.get("quotes")
        quote = quotes.get(currency) if isinstance(quotes, dict) else None
        if not _valid_quote(quote):
            quote = None
        updated = state.get("updated")
        updated = updated if _is_number(updated) else None
        attempt = state.get("attempt")
        # NaN is a float, so _is_number alone is not enough: a NaN
        # attempt would make retry NaN and crash timedelta() in the
        # settings screen (R3-2).
        attempt = attempt if _is_number(attempt) and isfinite(attempt) else 0
        live = bool(
            quote
            and state.get("outcome") == "success"
            and quote["updated"] == updated
        )
        # A stored attempt far in the future used to produce a retry
        # of ~10**18 seconds, which crashed the settings screen in
        # timedelta(seconds=retry) (R3-2). The cooldown is at most an
        # hour, so clamp the retry to it.
        retry = attempt + HOUR - time()
        retry = 0 if retry <= 0 else HOUR if retry > HOUR else retry
        return {
            "rate": quote["rate"] if quote else FIXED.get(currency, 1),
            "live": live,
            "source": quote["source"] if quote else None,
            "time": datetime.fromtimestamp(quote["updated"]) if quote else None,
            "retry": retry,
        }

    def refresh(self):
        try:
            self._refresh()
        except (sqlite3.Error, OSError) as exc:
            # The database is locked or unwritable (second instance,
            # backup running): keep the old rates and log it instead
            # of raising into the background refresh task (R3-11).
            from .applog import log_exception

            log_exception(exc, "rates.refresh database", self.database.path)

    def _refresh(self):
        now = time()
        with self.database.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT value FROM preferences WHERE key = ?", (KEY,)
            ).fetchone()
            try:
                previous = json.loads(row["value"]) if row else {}
            except (json.JSONDecodeError, ValueError):
                previous = {}
            if not isinstance(previous, dict):
                previous = {}
            last_attempt = previous.get("attempt", 0)
            last_attempt = last_attempt if _is_number(last_attempt) else 0
            if 0 <= now - last_attempt < HOUR:
                return
            pending = {**previous, "attempt": now, "outcome": "pending"}
            db.execute(
                "INSERT OR REPLACE INTO preferences VALUES (?, ?)",
                (KEY, json.dumps(pending)),
            )
        for url, source in SOURCES:
            try:
                # Stream the body with an overall deadline: the
                # per-read timeout (4, 5) does not stop a server that
                # dribbles one byte every few seconds, which used to
                # hang refresh() indefinitely (R3-16). Real responses
                # are a few KB; cap the body at 1 MB as well.
                response = requests.get(url, timeout=(4, 5), stream=True)
                response.raise_for_status()
                deadline = time() + 15
                chunks = []
                size = 0
                for chunk in response.iter_content(chunk_size=65536):
                    if time() > deadline:
                        raise requests.Timeout("rate response too slow")
                    size += len(chunk)
                    if size > 1024 * 1024:
                        raise ValueError("rate response too large")
                    chunks.append(chunk)
                data = json.loads(b"".join(chunks))
                if (data.get("base_code") or data.get("base")) != "USD" or data.get(
                    "result", "success"
                ) != "success":
                    continue
                rates = data["rates"]
                timestamp = time()
                quotes = {
                    currency: {"rate": value, "source": source, "updated": timestamp}
                    for currency, value in rates.items()
                    if currency in FIXED
                    and currency != "USD"
                    and type(value) in (int, float)
                    and isfinite(value)
                    and value > 0
                }
                if not quotes:
                    continue
                quotes["USD"] = {"rate": 1, "source": source, "updated": timestamp}
                old_quotes = previous.get("quotes")
                old_quotes = old_quotes if isinstance(old_quotes, dict) else {}
                self.database.set_setting(
                    KEY,
                    {
                        **pending,
                        "updated": timestamp,
                        "outcome": "success",
                        "quotes": {**old_quotes, **quotes},
                    },
                )
                return
            except (
                requests.RequestException,
                ValueError,
                KeyError,
                TypeError,
                AttributeError,
            ) as exc:
                # Log the failed source, then try the next one.
                from .applog import log_exception

                log_exception(exc, f"rates.refresh {source}", self.database.path)
                continue
        self.database.set_setting(KEY, {**pending, "outcome": "failed"})
