"""Gap-closure + harsh-condition checks (offline estimates, staleness,
exact remaining-months targets, Brazil values, corrupt restore)."""
from pathlib import Path
from tempfile import TemporaryDirectory
from time import time
from unittest import TestCase

from src.analytics import analyze, totals
from src.brazil_tax import brazil_estimate
from src.database import Database
from src.ledger import monthly_target
from src.rates import CURRENCIES, FIXED, MAX_CACHED_AGE, Rates


class GapsTest(TestCase):
    def test_fallback_table_covers_every_currency(self):
        self.assertEqual(len(CURRENCIES), 154)
        for code in CURRENCIES:
            self.assertGreater(FIXED[code], 0, code)

    def test_first_run_offline_conversion_is_labelled_estimate(self):
        with TemporaryDirectory() as directory:
            db = Database(Path(directory) / "p.sqlite", seed=False)
            ratio, stamp, estimate, stale = Rates(db).conversion_quote("USD", "PKR")
            self.assertEqual((ratio, stamp, estimate, stale), (280, None, True, False))
            ratio, stamp, estimate, stale = Rates(db).conversion_quote("PKR", "USD")
            self.assertAlmostEqual(ratio, 1 / 280)
            self.assertTrue(estimate)
            quote = Rates(db).quote("PKR")
            self.assertEqual(quote["rate"], 280)
            self.assertTrue(quote["estimate"])
            self.assertFalse(quote["live"])

    def test_stale_cached_quote_is_ignored_with_age(self):
        with TemporaryDirectory() as directory:
            db = Database(Path(directory) / "p.sqlite", seed=False)
            old = time() - MAX_CACHED_AGE - 86400
            db.set_setting("exchange_rates", {
                "outcome": "success", "updated": old,
                "quotes": {"PKR": {"rate": 100, "updated": old, "source": "ExchangeRate-API"}},
            })
            quote = Rates(db).quote("PKR")
            self.assertTrue(quote["stale"])
            self.assertEqual(quote["age_days"], 31)
            self.assertEqual(quote["rate"], 280)  # estimate, not the stale 100
            ratio, stamp, estimate, stale = Rates(db).conversion_quote("PKR", "USD")
            self.assertAlmostEqual(ratio, 1 / 280)
            self.assertTrue(estimate and stale)
            # Fresh quote is used and not flagged.
            db.set_setting("exchange_rates", {
                "outcome": "success", "updated": time(),
                "quotes": {"PKR": {"rate": 100, "updated": time(), "source": "ExchangeRate-API"}},
            })
            ratio, stamp, estimate, stale = Rates(db).conversion_quote("PKR", "USD")
            self.assertAlmostEqual(ratio, 0.01)
            self.assertFalse(estimate or stale)
            self.assertIsNotNone(stamp)

    def test_exact_remaining_months(self):
        self.assertEqual(monthly_target(80000, "2027-02", "2026-12"), 40000)  # not 267
        self.assertEqual(monthly_target(80000, "2027-01", "2026-12"), 80000)
        self.assertEqual(monthly_target(80000, "2026-12", "2026-12"), 80000)  # this month
        self.assertEqual(monthly_target(80000, "2026-06", "2026-12"), 80000)  # past
        self.assertEqual(monthly_target(0, "2027-06", "2026-12"), 0)
        self.assertEqual(monthly_target(-5000, "2027-06", "2026-12"), 0)
        self.assertEqual(monthly_target(100001, "2027-03", "2026-12"), 33334)
        self.assertEqual(monthly_target(80000, "", "2026-12"), 0)
        self.assertEqual(monthly_target(80000, None, "2026-12"), 0)

    def test_brazil_exact_values(self):
        self.assertEqual(brazil_estimate(10000, 1800, "noncumulative")["total"], 2558)   # Sao Paulo $25.58
        self.assertEqual(brazil_estimate(10000, 2300, "noncumulative")["total"], 3012)   # Maranhao $30.12
        self.assertEqual(brazil_estimate(10000, 1800, "noncumulative", ipi_base=10000, ipi_bps=1000)["total"], 3466)
        self.assertEqual(brazil_estimate(0, 1800, "noncumulative")["total"], 0)

    def test_empty_and_huge_and_negative(self):
        self.assertEqual(totals([]), (0, 0, 0))
        rows = [
            {"date": "2026-12-01", "type": "Income", "amount_minor": 100_000_000_000, "category": "", "description": "Big"},
            {"date": "2026-12-31", "type": "Expense", "amount_minor": 99_999_999_999, "category": "X", "description": "Out"},
        ]
        self.assertEqual(totals(rows), (100_000_000_000, 99_999_999_999, 1))
        result = analyze([], "2026-12", today=__import__("datetime").date(2026,12,24))
        self.assertEqual(result["burn"], 0)
        self.assertIsNone(analyze([], "2027-06", today=__import__("datetime").date(2026,12,24))["burn"])

    def test_corrupt_restore_loses_nothing(self):
        with TemporaryDirectory() as directory:
            db = Database(Path(directory) / "demo.sqlite", month="2026-12")
            before = db.snapshot()
            for bad in (None, [], "text", {"format": "nope"}, {"profiles": []}):
                with self.assertRaises(Exception):
                    db.restore(bad)
                self.assertEqual(db.snapshot(), before)

    def test_currency_round_trip_exact(self):
        with TemporaryDirectory() as directory:
            db = Database(Path(directory) / "demo.sqlite", month="2026-12")
            db.convert_currency("USD", "PKR", 280)
            income = totals(db.rows("transactions", "2026-12"))[0]
            self.assertEqual(income, 355000 * 280)
            db.convert_currency("PKR", "USD", 1 / 280)
            self.assertEqual(totals(db.rows("transactions", "2026-12")), (355000, 213100, 141900))
