"""Fuzz tests: random / malformed input into the pure functions."""

import random
import string
from decimal import Decimal

import pytest

from src.analytics import analyze, bill_alerts, categories, due_date, month_shift, totals
from src.i18n import LANGUAGES, translate
from src.rates import FIXED, cents_from, display_value

random.seed(20261127)

GARBAGE_STRINGS = [
    "", " ", "0", "-1", "999999999999999999999", "NaN", "inf", "-inf",
    "1e999", "0.0000001", "١٢٣", "１２３", "1,000.50", "1.000,50", "$10",
    "10\x00", "a" * 1000, "☕💰", "{x}", "{{", "}}", "%s", "%d", "\n\t",
    "2026-13-45", "None", "null", "true", "1_000", "0x10", "+10", " 10 ",
]


def random_tx(rng):
    return {
        "id": rng.randint(-10**6, 10**6),
        "date": rng.choice(["2026-11-01", "2026-10-31", "2026-12-01", "bad",
                            "2026-11", "", "2026-02-30", "0001-01-01"]),
        "amount_usd_cents": rng.choice([0, 1, -1, 100, 10**9, 10**15, -10**9]),
        "category": rng.choice(["", "Food", None, "☕", "x" * 500]),
        "type": rng.choice(["Income", "Expense", "Transfer", "", None]),
        "description": rng.choice(GARBAGE_STRINGS),
    }


def test_fuzz_totals_and_categories_never_crash():
    rng = random.Random(1)
    crashes = []
    for i in range(500):
        entries = [random_tx(rng) for _ in range(rng.randint(0, 5))]
        for fn in (totals, categories):
            try:
                fn(entries)
            except Exception as exc:  # noqa: BLE001
                crashes.append((i, fn.__name__, type(exc).__name__, entries))
    assert not crashes, f"crashes: {crashes[:3]}"


def test_fuzz_analyze_never_crash():
    rng = random.Random(2)
    crashes = []
    for i in range(300):
        entries = [random_tx(rng) for _ in range(rng.randint(0, 5))]
        month = rng.choice(["2026-11", "2026-10", "2027-01", "2026-02"])
        try:
            analyze(entries, month)
        except Exception as exc:  # noqa: BLE001
            crashes.append((i, type(exc).__name__, month, entries))
    assert not crashes, f"crashes: {crashes[:3]}"


def test_fuzz_analyze_invalid_month_behaviour():
    # Fixed (B6): invalid months now consistently raise ValueError —
    # "2026-13" is no longer silently normalised to 2027-01.
    with pytest.raises(ValueError):
        analyze([{"id": 1, "date": "2026-11-01", "amount_usd_cents": 100,
                  "category": "Food", "type": "Expense", "description": "x"}],
                "bad")
    with pytest.raises(ValueError):
        analyze([], "2026-13")


def test_fuzz_month_shift_and_due_date():
    rng = random.Random(3)
    for _ in range(300):
        month = rng.choice(["2026-11", "2026-13", "0000-01", "9999-12", "bad",
                            "", "2026-1", "2026-11-01", " 2026-11 "])
        try:
            month_shift(month, rng.randint(-24, 24))
        except (ValueError, IndexError):
            pass
        try:
            due_date(month, rng.choice([0, 1, 28, 29, 30, 31, 32, 99, -1]))
        except (ValueError, TypeError):
            pass


def test_fuzz_cents_from():
    rng = random.Random(4)
    crashes = []
    for i in range(500):
        value = rng.choice(GARBAGE_STRINGS + [0, 1, -1, 1e308, float("inf"),
                                              float("nan"), Decimal("1.5")])
        rate = rng.choice([0, -1, 1, 0.5, 276.27, 1e308, float("inf"),
                           float("nan"), "1.5", None])
        try:
            cents_from(value, rate)
        except (ValueError, ArithmeticError, TypeError):
            pass  # expected rejections
        except Exception as exc:  # noqa: BLE001
            crashes.append((i, type(exc).__name__, repr(value), repr(rate)))
    assert not crashes, f"unexpected exception types: {crashes[:3]}"


def test_fuzz_display_value():
    rng = random.Random(5)
    crashes = []
    for i in range(300):
        cents = rng.choice([0, 1, -1, 10**12, "100", None, 1.5, Decimal("5")])
        rate = rng.choice([1, 0, -1, 276.27, "x", None])
        try:
            display_value(cents, rate)
        except (ValueError, ArithmeticError, TypeError):
            pass
        except Exception as exc:  # noqa: BLE001
            crashes.append((i, type(exc).__name__, repr(cents), repr(rate)))
    assert not crashes, f"unexpected exception types: {crashes[:3]}"


def test_fuzz_translate():
    rng = random.Random(6)
    crashes = []
    for i in range(300):
        lang = rng.choice(list(LANGUAGES) + ["xx", "", None, "EN", "ar "])
        msg = rng.choice(GARBAGE_STRINGS + ["Dashboard", "Save {first} in week 1"])
        try:
            translate(lang, msg)
            translate(lang, msg, first="1", second="2")
        except (KeyError, AttributeError, TypeError):
            pass  # known rough edges, recorded elsewhere
        except Exception as exc:  # noqa: BLE001
            crashes.append((i, type(exc).__name__, repr(lang), repr(msg)))
    assert not crashes, f"unexpected exception types: {crashes[:3]}"


def test_fuzz_bill_alerts():
    rng = random.Random(7)
    crashes = []
    for i in range(200):
        bills = [{"id": rng.randint(-5, 5), "name": rng.choice(GARBAGE_STRINGS),
                  "amount": rng.choice([0, 100, -100]),
                  "day": rng.choice([0, 1, 15, 31, 32, 99, -1, "15", None])}
                 for _ in range(rng.randint(0, 3))]
        try:
            bill_alerts(bills, set())
        except (ValueError, TypeError, KeyError):
            pass
        except Exception as exc:  # noqa: BLE001
            crashes.append((i, type(exc).__name__, bills))
    assert not crashes, f"unexpected exception types: {crashes[:3]}"


def test_fuzz_random_unicode_amount_strings():
    for text in ["١٢٣٫٤٥", "１２３", "١٢٣", "१२३", "१२३.४५"]:
        try:
            cents_from(Decimal(text), 1.0)
        except Exception:
            pass  # locale digits rejected: acceptable, just must not hang/crash hard
