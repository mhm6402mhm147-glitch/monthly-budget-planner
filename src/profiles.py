"""Profile registry and portable saves. Each profile owns a distinct SQLite database."""
from datetime import date
import csv
import io
import json
from pathlib import Path
import re
from uuid import uuid4

from .database import Database
from .i18n import LANGUAGES
from .rates import CURRENCIES
from .money import to_minor

CATALOG = json.loads(Path(__file__).with_name("presets.json").read_text(encoding="utf-8"))
COUNTRIES = CATALOG["tax"]
KINDS = tuple(CATALOG["types"])
DEFAULT_COLORS = {"primary": "#0F4C5C", "accent": "#E9C46A", "background": "#F4F7F6", "sections": {}}
THEMES = {
    "Teal & Gold": ("#0F4C5C", "#E9C46A", "#F4F7F6"),
    "Dark": ("#12314B", "#7DC8F4", "#111927"),
    "Ocean Blue": ("#145479", "#8EE3EF", "#EDF7FB"),
    "Forest Green": ("#224638", "#E6BA6C", "#F4F6EE"),
    "Rose & Blush": ("#69354D", "#F1BFCA", "#FBF3F5"),
    "Sunset": ("#764031", "#FFD17B", "#FFF6ED"),
    "System": ("#0F4C5C", "#E9C46A", "#F4F7F6"),
    "Midnight Indigo": ("#26326b", "#a7baff", "#14182b"),
    "Lavender Mist": ("#53538d", "#e1c9f7", "#f8f4fc"),
    "Electric Citrus": ("#314924", "#dcf572", "#f7faee"),
    "Slate Minimal": ("#344054", "#c8d0db", "#f7f8fa"),
}
FORMAT = "budget-flet-profiles-v2"


def is_color(value):
    return isinstance(value, str) and bool(re.fullmatch(r"#[0-9a-fA-F]{6}", value))


def sections(profile, records):
    result = [(f"theme/{label}", label, profile["type"]) for label in CATALOG["types"][profile["type"]]]
    code, region = profile["country"], profile["region"]
    info = COUNTRIES.get(code, {})
    result += [(f"tax/{code}/{label}", label, "Tax and accountancy") for label in info.get("sections", [])]
    if region:
        result += [(f"regional/{code}/{region}/{label}", label, region)
                   for label in ("Regional tax and filings", "Local rates and evidence")]
    active = {section for section, _, _ in result}
    result += [(name, name.rsplit("/", 1)[-1], "Previous presets")
               for name in sorted({row["section"] for row in records} - active)]
    return result


class Profiles:
    def __init__(self, db):
        self.registry = db
        state = db.setting("profile_registry")
        if not state:
            first = {"id": "original", "name": "Demo" if db.fresh else "Existing profile",
                     "type": "Personal", "country": "US", "region": "", "colors": DEFAULT_COLORS}
            state = {"active": "original", "onboarded": not db.fresh, "profiles": [first]}
            db.set_setting("profile_registry", state)
        self.state = state
        retired_colors = [profile["colors"]["sections"] for profile in state["profiles"]
                          if "food" in profile["colors"]["sections"]]
        if retired_colors:
            for sections in retired_colors:
                sections.pop("food")
            self.save()

    def save(self):
        self.registry.set_setting("profile_registry", self.state)

    @property
    def active(self):
        return next(p for p in self.state["profiles"] if p["id"] == self.state["active"])

    def database(self, profile):
        return self.registry if profile["id"] == "original" else Database(
            self.registry.path.parent / "profiles" / (profile["id"] + ".sqlite3"), seed=False)

    def switch(self, ident):
        if any(p["id"] == ident for p in self.state["profiles"]):
            self.state["active"] = ident
            self.save()
        return self.database(self.active)

    def create(self, name, kind, country, region, currency, language, colors=None):
        if not name.strip() or kind not in KINDS or country not in COUNTRIES or currency not in CURRENCIES:
            raise ValueError("Invalid profile")
        profile = {"id": uuid4().hex, "name": name, "type": kind, "country": country, "region": region,
                   "colors": colors or DEFAULT_COLORS}
        db = self.database(profile)
        db.set_setting("currency", currency)
        db.set_setting("language", language)
        self.state["profiles"].append(profile)
        self.state["active"] = profile["id"]
        self.save()
        return db

    def export(self):
        return json.dumps({"format": FORMAT, "profiles": [
            {"profile": profile, "data": self.database(profile).snapshot()} for profile in self.state["profiles"]
        ]}, ensure_ascii=False, indent=2)

    def import_json(self, text):
        value = json.loads(text)
        if value.get("format") != FORMAT or not isinstance(value.get("profiles"), list) or not value["profiles"]:
            raise ValueError("Invalid backup format")
        copies = []
        for item in value["profiles"]:
            profile, data = item["profile"], item["data"]
            fields = ("name", "country", "region")
            if not all(isinstance(profile.get(key), str) for key in fields) or profile["type"] not in KINDS:
                raise ValueError("Invalid profile metadata")
            prefs = data["preferences"]
            if prefs.get("currency", "USD") not in CURRENCIES or prefs.get("language", "en") not in LANGUAGES:
                raise ValueError("Invalid profile settings")
            if type(prefs.get("bill_lead_days", 7)) is not int or not 1 <= prefs.get("bill_lead_days", 7) <= 30:
                raise ValueError("Invalid bill alert settings")
            colors = profile["colors"]
            if not all(is_color(colors[k]) for k in ("primary", "accent", "background")) or not all(
                    is_color(color) for color in colors["sections"].values()):
                raise ValueError("Invalid profile colors")
            colors["sections"].pop("food", None)
            copies.append(({**profile, "id": uuid4().hex}, data))
        written = []
        try:
            for profile, data in copies:
                db = self.database(profile)
                written.append(db.path)
                db.restore(data)
        except Exception:
            for path in written:
                path.unlink(missing_ok=True)
            raise
        self.state["profiles"].extend(profile for profile, _ in copies)
        self.state["active"] = copies[0][0]["id"]
        self.state["onboarded"] = True
        self.save()
        return len(copies)


CSV_HEADER = ("date", "type", "category", "name", "amount", "currency", "payment_method")


def export_csv(db, currency):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(CSV_HEADER)
    for row in db.rows("transactions"):
        amount = row["amount_minor"]
        writer.writerow([row["date"], row["type"], row["category"], row["description"],
                         f"{amount // 100}.{amount % 100:02}", currency, row["payment_method"]])
    return stream.getvalue()


def import_csv(db, text, currency):
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff"), newline=""))
    if tuple(reader.fieldnames or ()) not in (CSV_HEADER, CSV_HEADER[:-1]):
        raise ValueError("CSV columns must match a planner CSV export.")
    rows = []
    for record in reader:
        amount = record["amount"]
        if (not all(isinstance(record.get(key), str) for key in CSV_HEADER[:-1]) or None in record or
                record["type"] not in ("Income", "Expense") or record["currency"] != currency or
                not record["name"].strip() or not re.fullmatch(r"\d+(\.\d{1,2})?", amount) or
                date.fromisoformat(record["date"]).isoformat() != record["date"]):
            raise ValueError(f"Invalid transaction or different currency on CSV row {reader.line_num}.")
        minor = to_minor(amount)
        rows.append((record["date"], minor, record["category"], record.get("payment_method") or "Other",
                     record["type"], record["name"]))
    db.append_transactions(rows)
    return len(rows)
