"""Exchange-rate failure-point tests: network, malformed data, cache, conversion."""

import json
from decimal import Decimal
from unittest import mock

import pytest
import requests

from src.rates import FIXED, Rates, cents_from, display_value

CURRENCIES = list(FIXED)


class FakeResponse:
    def __init__(self, payload=None, status=200, text=None, json_error=False):
        self._payload = payload
        self.status_code = status
        self._text = text
        self._json_error = json_error

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"HTTP {self.status_code}")

    def json(self):
        if self._json_error:
            raise ValueError("bad json")
        return self._payload

    def iter_content(self, chunk_size=65536):
        # Mimics requests.Response for the streamed read in
        # Rates.refresh (R3-16): yields the JSON body in one chunk,
        # or invalid bytes when json_error is set.
        if self._json_error:
            yield b"not json{"
            return
        body = (self._text.encode() if self._text is not None
                else json.dumps(self._payload).encode())
        yield body


def good_payload():
    return {"result": "success", "base_code": "USD",
            "rates": {c: 1.5 for c in CURRENCIES if c != "USD"}}


@pytest.fixture()
def rates(db):
    return Rates(db)


def test_quote_unknown_currency_falls_back(rates):
    # Fixed (B1/B2): an unknown currency falls back to the USD rate (1)
    # instead of raising KeyError.
    quote = rates.quote("XXX")
    assert quote["rate"] == 1
    assert quote["live"] is False


def test_quote_all_supported_currencies(rates):
    for code in CURRENCIES:
        q = rates.quote(code)
        assert q["rate"] > 0
        assert q["live"] is False  # no live fetch yet: fixed fallback


def test_refresh_success_stores_live_quotes(db, rates):
    with mock.patch("src.rates.requests.get",
                    return_value=FakeResponse(good_payload())):
        rates.refresh()
    q = rates.quote("EUR")
    assert q["live"] is True
    assert q["rate"] == 1.5
    assert q["source"] == "ExchangeRate-API"


def test_refresh_connection_error_falls_back(db, rates):
    with mock.patch("src.rates.requests.get",
                    side_effect=requests.ConnectionError("offline")):
        rates.refresh()  # must not raise
    assert rates.quote("EUR")["rate"] == FIXED["EUR"]
    assert rates.quote("EUR")["live"] is False


def test_refresh_timeout_falls_back(db, rates):
    with mock.patch("src.rates.requests.get",
                    side_effect=requests.Timeout("slow")):
        rates.refresh()
    assert rates.quote("EUR")["live"] is False


def test_refresh_http500_tries_fallback_then_fails_softly(db, rates):
    calls = {"n": 0}

    def get(url, timeout=None, **kwargs):
        calls["n"] += 1
        return FakeResponse(status=500)

    with mock.patch("src.rates.requests.get", side_effect=get):
        rates.refresh()
    assert calls["n"] == 2  # primary + fallback attempted
    assert rates.quote("EUR")["live"] is False


def test_refresh_primary_bad_falls_through_to_fallback(db, rates):
    def get(url, timeout=None, **kwargs):
        if "er-api" in url:
            return FakeResponse({"result": "error", "base_code": "USD", "rates": {}})
        return FakeResponse({"base": "USD",
                             "rates": {c: 2.0 for c in CURRENCIES if c != "USD"}})

    with mock.patch("src.rates.requests.get", side_effect=get):
        rates.refresh()
    assert rates.quote("EUR")["rate"] == 2.0
    assert rates.quote("EUR")["source"] == "Frankfurter"


def test_refresh_malformed_json_falls_back(db, rates):
    with mock.patch("src.rates.requests.get",
                    return_value=FakeResponse(json_error=True)):
        rates.refresh()
    assert rates.quote("EUR")["live"] is False


def test_refresh_missing_rates_key(db, rates):
    with mock.patch("src.rates.requests.get",
                    return_value=FakeResponse({"result": "success",
                                               "base_code": "USD"})):
        rates.refresh()  # KeyError inside must be handled
    assert rates.quote("EUR")["live"] is False


def test_refresh_wrong_base_currency_ignored(db, rates):
    with mock.patch("src.rates.requests.get",
                    return_value=FakeResponse({"result": "success",
                                               "base_code": "EUR",
                                               "rates": {"USD": 1.1}})):
        rates.refresh()
    assert rates.quote("EUR")["live"] is False


def test_refresh_missing_currency_in_response(db, rates):
    payload = good_payload()
    del payload["rates"]["PKR"]
    with mock.patch("src.rates.requests.get",
                    return_value=FakeResponse(payload)):
        rates.refresh()
    assert rates.quote("EUR")["live"] is True
    assert rates.quote("PKR")["rate"] == FIXED["PKR"]
    assert rates.quote("PKR")["live"] is False


def test_refresh_zero_and_negative_rates_filtered(db, rates):
    payload = good_payload()
    payload["rates"]["EUR"] = 0
    payload["rates"]["GBP"] = -1.2
    payload["rates"]["JPY"] = float("inf")
    payload["rates"]["INR"] = "not-a-number"
    with mock.patch("src.rates.requests.get",
                    return_value=FakeResponse(payload)):
        rates.refresh()
    assert rates.quote("EUR")["rate"] == FIXED["EUR"]
    assert rates.quote("GBP")["rate"] == FIXED["GBP"]
    assert rates.quote("JPY")["rate"] == FIXED["JPY"]
    assert rates.quote("INR")["rate"] == FIXED["INR"]


def test_refresh_cooldown_blocks_second_call(db, rates):
    with mock.patch("src.rates.requests.get",
                    return_value=FakeResponse(good_payload())) as getter:
        rates.refresh()
        rates.refresh()
    assert getter.call_count == 1


def test_refresh_after_cooldown_expires(db, rates):
    import time
    with mock.patch("src.rates.requests.get",
                    return_value=FakeResponse(good_payload())) as getter:
        rates.refresh()
        state = db.setting("exchange_rates")
        state["attempt"] = time.time() - 3700  # > 1 hour ago
        db.set_setting("exchange_rates", state)
        rates.refresh()
    assert getter.call_count == 2


def test_corrupt_rates_setting_does_not_crash_quote(db, rates):
    db.set_setting("exchange_rates", "not-a-dict")
    q = rates.quote("EUR")  # must fall back to FIXED, not raise
    assert q["rate"] == FIXED["EUR"]


def test_rates_setting_with_partial_quote_does_not_crash(db, rates):
    db.set_setting("exchange_rates", {"outcome": "success", "updated": 1234567890,
                                      "quotes": {"EUR": {"rate": 0.9}}})
    q = rates.quote("EUR")  # missing 'updated'/'source' keys in quote dict
    assert q["rate"] == 0.9 or q["rate"] == FIXED["EUR"]


def test_rates_setting_with_bad_timestamp(db, rates):
    db.set_setting("exchange_rates", {
        "outcome": "success", "updated": "not-a-timestamp",
        "quotes": {"EUR": {"rate": 0.9, "source": "X", "updated": "not-a-timestamp"}}})
    q = rates.quote("EUR")
    assert q["rate"] in (0.9, FIXED["EUR"])


# ---- conversion maths -------------------------------------------------

@pytest.mark.parametrize("value,rate,expected", [
    (Decimal("10.00"), 1.0, 1000),
    (Decimal("10.005"), 1.0, 1001),   # half-up rounding
    (Decimal("0.01"), 1.0, 1),
    (Decimal("0.004"), 1.0, 0),
    (Decimal("100"), 276.27, 36),     # PKR 100 -> ~$0.36
    (Decimal("150"), 150.0, 100),     # JPY 150 -> $1.00
    (Decimal("0"), 1.0, 0),
])
def test_cents_from(value, rate, expected):
    assert cents_from(value, rate) == expected


@pytest.mark.parametrize("bad_value,bad_rate", [
    (Decimal("NaN"), 1.0),
    (Decimal("Infinity"), 1.0),
    (Decimal("10"), 0),
    (Decimal("10"), -1.0),
    (Decimal("-5"), 1.0),
    (Decimal("1000000000000"), 1.0),  # above $1e9 cap
    ("abc", 1.0),
    (None, 1.0),
    (Decimal("10"), None),
    (Decimal("10"), "abc"),
])
def test_cents_from_rejects_bad_input(bad_value, bad_rate):
    with pytest.raises((ValueError, ArithmeticError, TypeError)):
        cents_from(bad_value, bad_rate)


def test_display_value_roundtrip():
    for code, rate in FIXED.items():
        cents = cents_from(Decimal("123.45"), rate)
        back = display_value(cents, rate)
        # Stored in USD cents, so round-trip error can be up to half a USD
        # cent expressed in the display currency (large for PKR/JPY).
        assert abs(back - Decimal("123.45")) < Decimal(str(rate)) * Decimal("0.01"), code


def test_display_value_bad_input():
    with pytest.raises((ValueError, ArithmeticError, TypeError)):
        display_value(None, 1.0)
    with pytest.raises((ValueError, ArithmeticError, TypeError)):
        display_value(100, "abc")


def test_large_pkr_and_jpy_amounts():
    assert cents_from(Decimal("1000000"), 276.27) == 361965  # ~$3,619.65
    assert cents_from(Decimal("1000000"), 150.0) == 666667   # ~$6,666.67


def test_cents_from_float_input():
    # Floats are what a careless caller might pass; must not silently mis-round.
    assert cents_from(10.10, 1.0) == 1010
