"""USD exchange-rate quotes and an hourly SQLite-backed refresh cooldown."""

from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from math import isfinite
from time import time
import json
import requests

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
    corrupt and falls back to the fixed rates (see B1)."""
    return (
        isinstance(quote, dict)
        and _is_number(quote.get("rate"))
        and quote["rate"] > 0
        and _is_number(quote.get("updated"))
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
        attempt = attempt if _is_number(attempt) else 0
        live = bool(
            quote
            and state.get("outcome") == "success"
            and quote["updated"] == updated
        )
        return {
            "rate": quote["rate"] if quote else FIXED.get(currency, 1),
            "live": live,
            "source": quote["source"] if quote else None,
            "time": datetime.fromtimestamp(quote["updated"]) if quote else None,
            "retry": max(0, attempt + HOUR - time()),
        }

    def refresh(self):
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
                response = requests.get(url, timeout=(4, 5))
                response.raise_for_status()
                data = response.json()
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
