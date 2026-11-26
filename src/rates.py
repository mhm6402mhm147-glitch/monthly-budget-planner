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


class Rates:
    def __init__(self, database):
        self.database = database

    def state(self):
        return self.database.setting(KEY, {})

    def quote(self, currency):
        state = self.state()
        quote = state.get("quotes", {}).get(currency)
        live = bool(
            quote
            and state.get("outcome") == "success"
            and quote["updated"] == state.get("updated")
        )
        return {
            "rate": quote["rate"] if quote else FIXED[currency],
            "live": live,
            "source": quote["source"] if quote else None,
            "time": datetime.fromtimestamp(quote["updated"]) if quote else None,
            "retry": max(0, state.get("attempt", 0) + HOUR - time()),
        }

    def refresh(self):
        now = time()
        with self.database.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT value FROM preferences WHERE key = ?", (KEY,)
            ).fetchone()
            previous = json.loads(row["value"]) if row else {}
            last_attempt = previous.get("attempt", 0)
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
                self.database.set_setting(
                    KEY,
                    {
                        **pending,
                        "updated": timestamp,
                        "outcome": "success",
                        "quotes": {**previous.get("quotes", {}), **quotes},
                    },
                )
                return
            except (
                requests.RequestException,
                ValueError,
                KeyError,
                TypeError,
                AttributeError,
            ):
                continue
        self.database.set_setting(KEY, {**pending, "outcome": "failed"})
