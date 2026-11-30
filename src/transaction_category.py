"""Category choices combine presets with names stored in the current profile."""
import json
from pathlib import Path

PRESETS = json.loads(Path(__file__).with_name("transaction_categories.json").read_text(encoding="utf-8"))


def choices(db, profile_type):
    names = {*PRESETS[profile_type], *db.setting("custom_categories", []),
             *(row["name"] for row in db.rows("budgets")),
             *(row["category"] for row in db.rows("transactions"))}
    names.discard("")
    return names


def add_custom(db, names, name, translate):
    entered = name.casefold()
    existing = next((item for item in sorted(names) if entered in (item.casefold(), translate(item).casefold())), None)
    if existing is not None:
        return existing
    db.set_setting("custom_categories", [*db.setting("custom_categories", []), name])
    names.add(name)
    return name
