from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from src.analytics import totals
from src.database import Database
from src.ledger import monthly_target
from src.rates import Rates


class LedgerTest(TestCase):
    def test_demo_stays_exact(self):
        with TemporaryDirectory() as directory:
            demo = Database(Path(directory) / "demo.sqlite", month="2026-12")
            self.assertEqual(totals(demo.rows("transactions", "2026-12")), (355000, 213100, 141900))
            self.assertFalse(any(row["source"] for row in demo.rows("transactions")))

    def test_postings_edit_delete_roundtrip_and_explicit_conversion(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            db = Database(root / "profile.sqlite", seed=False)
            db.set_setting("currency", "PKR")
            month = "2026-12"
            db.save("subscriptions", {"name": "Internet", "amount": 200000, "day": 7}, month=month)
            self.assertEqual(db.rows("subscriptions")[0]["amount"], 200000)
            self.assertEqual(totals(db.rows("transactions", month)), (0, 200000, -200000))
            row = db.rows("subscriptions")[0]
            db.save("subscriptions", {**row, "amount": 210000}, row["id"], "2027-01")
            self.assertEqual([item["amount_minor"] for item in db.rows("transactions", month)], [210000])
            db.save("paychecks", {"name":"Wages","date":month + "-02","amount":300000,"essentials":180000,"savings":60000,"other":60000}, month=month)
            db.save("bills", {"name":"Power","amount":10000,"day":30}, month=month)
            db.toggle_bill(db.rows("bills")[0]["id"], month)
            db.save("goals", {"name":"Emergency","amount":20000,"target":100000,"deadline":"2027-01"}, month=month)
            db.change_balance("goals", db.rows("goals")[0]["id"], 10000, month)
            db.save("debts", {"name":"Loan","amount":50000,"target":90000,"deadline":"2027-01"}, month=month)
            db.save("accounts", {"name":"Cash","amount":50000,"type":"Asset"}, month=month)
            db.save("presets", {"name":"Other","section":"theme/Insurance renewals","date":month+"-05","amount":1000,"notes":"","status":"Planned"}, month=month)
            db.toggle_week(1, month)
            self.assertEqual(len(db.rows("transactions", month)), 9)
            self.assertEqual(monthly_target(80000, "2027-02", month), 40000)  # exact remaining months
            self.assertEqual(monthly_target(80000, "2027-01", month), 80000)
            ratio, stamp, estimate, stale = Rates(db).conversion_quote("PKR", "USD")
            self.assertTrue(estimate)  # bundled offline estimate, labelled
            self.assertAlmostEqual(ratio, 1 / 280)
            from time import time as _now
            db.set_setting("exchange_rates", {"quotes":{"PKR":{"rate":100,"updated":_now()}}})
            ratio, _, estimate, stale = Rates(db).conversion_quote("PKR", "USD")
            self.assertFalse(estimate or stale)
            db.convert_currency("PKR", "USD", ratio)
            self.assertEqual(db.setting("currency"), "USD")
            self.assertEqual(db.rows("subscriptions")[0]["amount"], 2100)
            self.assertEqual(db.rows("paychecks")[0]["essentials"], 1800)
            self.assertEqual(db.rows("goals")[0]["deadline"], "2027-01")
            self.assertEqual(db.setting("challenge_amounts")[0], 1)
            restored = Database(root / "copy.sqlite", seed=False)
            restored.restore(db.snapshot())
            restored.delete("subscriptions", row["id"])
            self.assertFalse(any(tx["source"] == "subscriptions" for tx in restored.rows("transactions", month)))

    def test_retired_sections_are_removed_on_open_and_json_restore(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "legacy.sqlite"
            db = Database(path, month="2026-12")
            original = db.snapshot()
            with db.connect() as connection:
                for source in ("meals", "groceries"):
                    connection.execute(f"CREATE TABLE {source} (id INTEGER PRIMARY KEY)")
                    connection.execute(f"INSERT INTO {source} DEFAULT VALUES")
                    db._linked(connection, source, "1",
                               ("2026-12-15", 12345, "Groceries", "Other", "Expense", "Retired " + source), True)
            legacy = db.snapshot()
            legacy.update(meals=[{"id": 1}], groceries=[{"id": 1}])
            migrated = Database(path)
            self.assertEqual(migrated.snapshot(), original)
            with migrated.connect() as connection:
                self.assertEqual(connection.execute("SELECT count(*) FROM sqlite_master WHERE name IN "
                                                    "('meals', 'groceries')").fetchone()[0], 0)
            restored = Database(Path(directory) / "import.sqlite", seed=False)
            restored.restore(legacy)
            self.assertEqual(restored.snapshot(), original)
            self.assertTrue(any(row["description"] == "Grocery shops" for row in restored.rows("transactions")))
