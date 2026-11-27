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
"""All circulating fiat currencies (ISO 4217, active codes as of
November 2026, cross-checked against the ISO 4217 list and the live
er-api response) — 154 codes. Excluded on purpose: funds /
unit-of-account codes (BOV, CHE, CHW, CLF, COU, MXV, USN, UYI, UYW,
VED), supranational / bond-market units (XSU, XUA, XBA, XBB, XBC, XBD,
XAD, XTS, XXX), precious metals (XAG, XAU, XPD, XPT) and the IMF's
SDR (XDR), and historic codes (ANG, BGN, HRK, SLL, ZWL, ...).
The live source (er-api) returns rates for 152 of these; KPW and SVC
are not covered by it and use the fixed fallback rates in FIXED
(SVC is pegged 8.75/USD; KPW uses the official ~900/USD rate)."""
ALL_CURRENCIES = (
    ("AED", "United Arab Emirates dirham"),
    ("AFN", "Afghan afghani"),
    ("ALL", "Albanian lek"),
    ("AMD", "Armenian dram"),
    ("AOA", "Angolan kwanza"),
    ("ARS", "Argentine peso"),
    ("AUD", "Australian dollar"),
    ("AWG", "Aruban florin"),
    ("AZN", "Azerbaijani manat"),
    ("BAM", "Bosnia and Herzegovina convertible mark"),
    ("BBD", "Barbados dollar"),
    ("BDT", "Bangladeshi taka"),
    ("BHD", "Bahraini dinar"),
    ("BIF", "Burundian franc"),
    ("BMD", "Bermudian dollar"),
    ("BND", "Brunei dollar"),
    ("BOB", "Boliviano"),
    ("BRL", "Brazilian real"),
    ("BSD", "Bahamian dollar"),
    ("BTN", "Bhutanese ngultrum"),
    ("BWP", "Botswana pula"),
    ("BYN", "Belarusian rubel"),
    ("BZD", "Belize dollar"),
    ("CAD", "Canadian dollar"),
    ("CDF", "Congolese franc"),
    ("CHF", "Swiss franc"),
    ("CLP", "Chilean peso"),
    ("CNY", "Chinese yuan"),
    ("COP", "Colombian peso"),
    ("CRC", "Costa Rican colon"),
    ("CUP", "Cuban peso"),
    ("CVE", "Cape Verdean escudo"),
    ("CZK", "Czech koruna"),
    ("DJF", "Djiboutian franc"),
    ("DKK", "Danish krone"),
    ("DOP", "Dominican peso"),
    ("DZD", "Algerian dinar"),
    ("EGP", "Egyptian pound"),
    ("ERN", "Eritrean nakfa"),
    ("ETB", "Ethiopian birr"),
    ("EUR", "Euro"),
    ("FJD", "Fijian dollar"),
    ("FKP", "Falkland Islands pound"),
    ("GBP", "Pound sterling"),
    ("GEL", "Georgian lari"),
    ("GHS", "Ghanaian cedi"),
    ("GIP", "Gibraltar pound"),
    ("GMD", "Gambian dalasi"),
    ("GNF", "Guinean franc"),
    ("GTQ", "Guatemalan quetzal"),
    ("GYD", "Guyanese dollar"),
    ("HKD", "Hong Kong dollar"),
    ("HNL", "Honduran lempira"),
    ("HTG", "Haitian gourde"),
    ("HUF", "Hungarian forint"),
    ("IDR", "Indonesian rupiah"),
    ("ILS", "Israeli new shekel"),
    ("INR", "Indian rupee"),
    ("IQD", "Iraqi dinar"),
    ("IRR", "Iranian rial"),
    ("ISK", "Icelandic króna"),
    ("JMD", "Jamaican dollar"),
    ("JOD", "Jordanian dinar"),
    ("JPY", "Japanese yen"),
    ("KES", "Kenyan shilling"),
    ("KGS", "Kyrgyzstani som"),
    ("KHR", "Cambodian riel"),
    ("KMF", "Comoro franc"),
    ("KPW", "North Korean won"),
    ("KRW", "South Korean won"),
    ("KWD", "Kuwaiti dinar"),
    ("KYD", "Cayman Islands dollar"),
    ("KZT", "Kazakhstani tenge"),
    ("LAK", "Lao kip"),
    ("LBP", "Lebanese pound"),
    ("LKR", "Sri Lankan rupee"),
    ("LRD", "Liberian dollar"),
    ("LSL", "Lesotho loti"),
    ("LYD", "Libyan dinar"),
    ("MAD", "Moroccan dirham"),
    ("MDL", "Moldovan leu"),
    ("MGA", "Malagasy ariary"),
    ("MKD", "Macedonian denar"),
    ("MMK", "Myanmar kyat"),
    ("MNT", "Mongolian tögrög"),
    ("MOP", "Macanese pataca"),
    ("MRU", "Mauritanian ouguiya"),
    ("MUR", "Mauritian rupee"),
    ("MVR", "Maldivian rufiyaa"),
    ("MWK", "Malawian kwacha"),
    ("MXN", "Mexican peso"),
    ("MYR", "Malaysian ringgit"),
    ("MZN", "Mozambican metical"),
    ("NAD", "Namibian dollar"),
    ("NGN", "Nigerian naira"),
    ("NIO", "Nicaraguan córdoba"),
    ("NOK", "Norwegian krone"),
    ("NPR", "Nepalese rupee"),
    ("NZD", "New Zealand dollar"),
    ("OMR", "Omani rial"),
    ("PAB", "Panamanian balboa"),
    ("PEN", "Peruvian sol"),
    ("PGK", "Papua New Guinean kina"),
    ("PHP", "Philippine peso"),
    ("PKR", "Pakistani rupee"),
    ("PLN", "Polish złoty"),
    ("PYG", "Paraguayan guaraní"),
    ("QAR", "Qatari riyal"),
    ("RON", "Romanian leu"),
    ("RSD", "Serbian dinar"),
    ("RUB", "Russian ruble"),
    ("RWF", "Rwandan franc"),
    ("SAR", "Saudi riyal"),
    ("SBD", "Solomon Islands dollar"),
    ("SCR", "Seychelles rupee"),
    ("SDG", "Sudanese pound"),
    ("SEK", "Swedish krona"),
    ("SGD", "Singapore dollar"),
    ("SHP", "Saint Helena pound"),
    ("SLE", "Sierra Leonean leone"),
    ("SOS", "Somali shilling"),
    ("SRD", "Surinamese dollar"),
    ("SSP", "South Sudanese pound"),
    ("STN", "São Tomé and Príncipe dobra"),
    ("SVC", "Salvadoran colón"),
    ("SYP", "Syrian pound"),
    ("SZL", "Swazi lilangeni"),
    ("THB", "Thai baht"),
    ("TJS", "Tajikistani somoni"),
    ("TMT", "Turkmenistani manat"),
    ("TND", "Tunisian dinar"),
    ("TOP", "Tongan paʻanga"),
    ("TRY", "Turkish lira"),
    ("TTD", "Trinidad and Tobago dollar"),
    ("TWD", "New Taiwan dollar"),
    ("TZS", "Tanzanian shilling"),
    ("UAH", "Ukrainian hryvnia"),
    ("UGX", "Ugandan shilling"),
    ("USD", "United States dollar"),
    ("UYU", "Uruguayan peso"),
    ("UZS", "Uzbekistani sum"),
    ("VES", "Venezuelan bolívar soberano"),
    ("VND", "Vietnamese đồng"),
    ("VUV", "Vanuatu vatu"),
    ("WST", "Samoan tala"),
    ("XAF", "Central African CFA franc"),
    ("XCD", "East Caribbean dollar"),
    ("XCG", "Caribbean guilder"),
    ("XOF", "West African CFA franc"),
    ("XPF", "CFP franc (franc Pacifique)"),
    ("YER", "Yemeni rial"),
    ("ZAR", "South African rand"),
    ("ZMW", "Zambian kwacha"),
    ("ZWG", "Zimbabwe Gold"),
)

CURRENCY_CODES = frozenset(code for code, _ in ALL_CURRENCIES)
CURRENCY_NAMES = dict(ALL_CURRENCIES)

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
    # Pegged / official rates for the two codes no live source covers:
    # SVC is hard-pegged to the USD at 8.75; KPW uses the official
    # ~900/USD rate. Every other currency without a live/cached rate
    # is shown in USD (see quote() "available" flag).
    "SVC": 8.75,
    "KPW": 900,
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
        # "available" tells the UI whether this currency has any real
        # rate (live, cached or fixed). A supported currency with no
        # rate at all (never fetched, nothing cached, not in FIXED)
        # keeps rate 1 so old callers/tests still see the USD fallback,
        # but the app displays amounts in USD instead of at a
        # meaningless 1:1 rate — see Planner.display_currency.
        available = bool(quote) or currency in FIXED
        return {
            "rate": quote["rate"] if quote else FIXED.get(currency, 1),
            "live": live,
            "available": available,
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
                    if currency in CURRENCY_CODES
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
