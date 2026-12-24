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
# Bundled offline estimates (approximate units per USD), labelled as such
# in the interface; refresh online before relying on them for a conversion.
FALLBACK_AS_OF = "December 2026"
FIXED = {
    "AED": 3.6725,
    "AFN": 65,
    "ALL": 83,
    "AMD": 385,
    "AOA": 915,
    "ARS": 1450,
    "AUD": 1.53,
    "AWG": 1.79,
    "AZN": 1.7,
    "BAM": 1.68,
    "BBD": 2,
    "BDT": 122,
    "BHD": 0.376,
    "BIF": 3000,
    "BMD": 1,
    "BND": 1.29,
    "BOB": 6.91,
    "BRL": 5.4,
    "BSD": 1,
    "BTN": 88,
    "BWP": 13.6,
    "BYN": 3,
    "BZD": 2,
    "CAD": 1.38,
    "CDF": 2850,
    "CHF": 0.8,
    "CLP": 950,
    "CNY": 7.1,
    "COP": 4100,
    "CRC": 500,
    "CUP": 24,
    "CVE": 110,
    "CZK": 21,
    "DJF": 177,
    "DKK": 6.42,
    "DOP": 62,
    "DZD": 135,
    "EGP": 48,
    "ERN": 15,
    "ETB": 140,
    "EUR": 0.86,
    "FJD": 2.25,
    "FKP": 0.75,
    "GBP": 0.75,
    "GEL": 2.7,
    "GHS": 11,
    "GIP": 0.75,
    "GMD": 72,
    "GNF": 8700,
    "GTQ": 7.7,
    "GYD": 209,
    "HKD": 7.8,
    "HNL": 26,
    "HTG": 131,
    "HUF": 340,
    "IDR": 16500,
    "ILS": 3.3,
    "INR": 88,
    "IQD": 1310,
    "IRR": 42000,
    "ISK": 125,
    "JMD": 160,
    "JOD": 0.709,
    "JPY": 150,
    "KES": 129,
    "KGS": 87,
    "KHR": 4000,
    "KMF": 431,
    "KPW": 900,
    "KRW": 1450,
    "KWD": 0.31,
    "KYD": 0.833,
    "KZT": 510,
    "LAK": 21500,
    "LBP": 89500,
    "LKR": 300,
    "LRD": 185,
    "LSL": 17.5,
    "LYD": 4.85,
    "MAD": 9.2,
    "MDL": 17,
    "MGA": 4600,
    "MKD": 59,
    "MMK": 2100,
    "MNT": 3600,
    "MOP": 8.03,
    "MRU": 40,
    "MUR": 46,
    "MVR": 15.4,
    "MWK": 1750,
    "MXN": 18.5,
    "MYR": 4.2,
    "MZN": 64,
    "NAD": 17.5,
    "NGN": 1460,
    "NIO": 36.8,
    "NOK": 10.5,
    "NPR": 141,
    "NZD": 1.7,
    "OMR": 0.385,
    "PAB": 1,
    "PEN": 3.75,
    "PGK": 4.3,
    "PHP": 59,
    "PKR": 280,
    "PLN": 3.65,
    "PYG": 7300,
    "QAR": 3.64,
    "RON": 4.35,
    "RSD": 101,
    "RUB": 82,
    "RWF": 1450,
    "SAR": 3.75,
    "SBD": 8.4,
    "SCR": 14,
    "SDG": 600,
    "SEK": 9.5,
    "SGD": 1.29,
    "SHP": 0.75,
    "SLE": 23,
    "SOS": 571,
    "SRD": 38,
    "SSP": 4600,
    "STN": 24.5,
    "SYP": 13000,
    "SZL": 17.5,
    "THB": 32.5,
    "TJS": 10.5,
    "TMT": 3.5,
    "TND": 2.95,
    "TOP": 2.35,
    "TRY": 42,
    "TTD": 6.8,
    "TWD": 31,
    "TZS": 2500,
    "UAH": 42,
    "UGX": 3600,
    "USD": 1,
    "UYU": 40,
    "UZS": 12200,
    "VES": 230,
    "VND": 26300,
    "VUV": 120,
    "WST": 2.75,
    "XAF": 563,
    "XCD": 2.7,
    "XCG": 1.79,
    "XDR": 0.73,
    "XOF": 563,
    "XPF": 102,
    "YER": 250,
    "ZAR": 17.5,
    "ZMW": 24,
    "ZWG": 27,
}
CURRENCIES = tuple(json.loads(Path(__file__).with_name("currencies.json").read_text(encoding="utf-8")))
HOUR = 3600
# Downloaded quotes older than this are stale: shown with their age but
# never used for a conversion; the labelled offline estimate is used.
MAX_CACHED_AGE = 30 * 24 * HOUR
KEY = "exchange_rates"


class Rates:
    def __init__(self, database):
        self.database = database

    def state(self):
        return self.database.setting(KEY, {})

    def quote(self, currency):
        state = self.state()
        quote = state.get("quotes", {}).get(currency)
        age = max(0.0, time() - quote["updated"]) if quote else None
        stale = age is not None and age > MAX_CACHED_AGE
        live = bool(
            quote
            and not stale
            and state.get("outcome") == "success"
            and quote["updated"] == state.get("updated")
        )
        return {
            "rate": 1 if currency == "USD" else (quote["rate"] if quote and not stale else FIXED[currency]),
            "live": live,
            "source": quote["source"] if quote and not stale else None,
            "time": datetime.fromtimestamp(quote["updated"]) if quote else None,
            "age_days": int(age // (24 * HOUR)) if age is not None else None,
            "stale": stale,
            "estimate": currency != "USD" and (not quote or stale),
            "retry": max(0, state.get("attempt", 0) + HOUR - time()),
        }

    def conversion_quote(self, old, new):
        """Return (ratio, oldest_used_stamp, estimate, stale_ignored).

        A side with no downloaded quote, or one older than the staleness
        limit, uses the bundled offline estimate and is flagged so the
        confirmation can label it; it is never used silently.
        """
        quotes = self.state().get("quotes", {})
        now = time()
        def side(code):
            if code == "USD":
                return 1, None, False, False
            quote = quotes.get(code)
            if quote and now - quote["updated"] <= MAX_CACHED_AGE:
                return quote["rate"], quote["updated"], False, False
            return FIXED[code], None, True, bool(quote)
        old_rate, old_stamp, old_est, old_stale = side(old)
        new_rate, new_stamp, new_est, new_stale = side(new)
        stamps = [stamp for stamp in (old_stamp, new_stamp) if stamp is not None]
        stamp = datetime.fromtimestamp(min(stamps)) if stamps else None
        return new_rate / old_rate, stamp, old_est or new_est, old_stale or new_stale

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
