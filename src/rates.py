"""USD exchange-rate quotes and an hourly SQLite-backed refresh cooldown."""

from datetime import datetime
from math import isfinite
from time import time
import json
from pathlib import Path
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
CURRENCIES = tuple(json.loads(Path(__file__).with_name("currencies.json").read_text(encoding="utf-8")))
HOUR = 3600
KEY = "exchange_rates"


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
            "rate": quote["rate"] if quote else FIXED.get(currency),
            "live": live,
            "source": quote["source"] if quote else None,
            "time": datetime.fromtimestamp(quote["updated"]) if quote else None,
            "retry": max(0, state.get("attempt", 0) + HOUR - time()),
        }

    def conversion_quote(self, old, new):
        quotes = self.state().get("quotes", {})
        old_rate = 1 if old == "USD" else quotes.get(old, {}).get("rate")
        new_rate = 1 if new == "USD" else quotes.get(new, {}).get("rate")
        if old_rate and new_rate:
            times = [quotes[code]["updated"] for code in (old, new) if code != "USD"]
            return new_rate / old_rate, datetime.fromtimestamp(min(times))
        return None

    def refresh(self, force=False):
        now = time()
        with self.database.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT value FROM preferences WHERE key = ?", (KEY,)
            ).fetchone()
            previous = json.loads(row["value"]) if row else {}
            last_attempt = previous.get("attempt", 0)
            if not force and 0 <= now - last_attempt < HOUR:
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
                    if currency in CURRENCIES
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
