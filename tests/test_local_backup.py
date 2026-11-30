"""Round-trip local backup files between independent SQLite workspaces."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase

from src.database import Database
from src.profiles import Profiles, export_csv, import_csv


class LocalBackupTest(TestCase):
    def test_json_and_csv_round_trip(self):
        with TemporaryDirectory() as root:
            path = Path(root)
            source = Profiles(Database(path / "source" / "planner.sqlite3"))
            source_db = source.create("Studio", "Business", "PK", "Punjab", "PKR", "en")
            source_db.set_setting("custom_categories", ["Studio supplies"])
            source_db.append_transactions([("2026-11-28", 200000, "Utilities", "Card", "Expense", "Internet")])
            json_file = path / "planner.json"
            csv_file = path / "studio.csv"
            json_file.write_text(source.export(), encoding="utf-8")
            csv_file.write_text(export_csv(source_db, "PKR"), encoding="utf-8", newline="")

            destination = Profiles(Database(path / "destination" / "planner.sqlite3"))
            self.assertEqual(destination.import_json(json_file.read_text(encoding="utf-8")), 2)
            saved = next(p for p in destination.state["profiles"] if p["name"] == "Studio")
            restored = destination.database(saved)
            self.assertEqual(restored.setting("currency"), "PKR")
            self.assertEqual(restored.setting("custom_categories"), ["Studio supplies"])
            self.assertEqual(restored.rows("transactions")[0]["amount_minor"], 200000)

            csv_target = destination.create("CSV profile", "Personal", "PK", "Punjab", "PKR", "en")
            self.assertIsNone(csv_target.setting("custom_categories"))
            self.assertEqual(import_csv(csv_target, csv_file.read_text(encoding="utf-8"), "PKR"), 1)
            row = csv_target.rows("transactions")[0]
            self.assertEqual((row["description"], row["amount_minor"]), ("Internet", 200000))
