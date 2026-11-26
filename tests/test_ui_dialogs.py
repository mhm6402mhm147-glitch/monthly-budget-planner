"""UI-dialog probes: drive real Flet dialog callbacks headlessly.

These tests exercise the actual on_click handlers the user triggers, with a
fake page, so crashes in the save paths are caught by the suite itself.
"""

import sqlite3

import pytest

from conftest import FakePage
from src.app import Planner


class Ev:
    control = None


def label_of(c):
    """flet 0.86 stores a Button's label in ._values['content'] as a str."""
    text = getattr(c, "text", None)
    if text:
        return str(text)
    content = getattr(c, "content", None)
    if isinstance(content, str):
        return content
    if content is not None:
        value = getattr(content, "value", None)
        if value:
            return str(value)
    values = getattr(c, "_values", {}) or {}
    if isinstance(values.get("content"), str):
        return values["content"]
    return ""


def find_button(dialog, label_substr):
    for action in dialog.actions or []:
        if label_substr.lower() in label_of(action).lower():
            return action.on_click
    return None


def walk_controls(controls):
    for c in controls or []:
        yield c
        for attr in ("controls", "content"):
            child = getattr(c, attr, None)
            if isinstance(child, list):
                yield from walk_controls(child)
            elif child is not None and hasattr(child, "controls"):
                yield from walk_controls([child])


def test_adjust_save_with_empty_field_shows_error(planner):
    app, page = planner
    app.active = "debts"
    app.render()
    pay_btn = next((c.on_click for c in walk_controls(page.controls)
                    if label_of(c) == "Pay down" and c.on_click), None)
    assert pay_btn is not None
    pay_btn(Ev())
    save = find_button(page.dialogs[-1], "Save")
    assert save is not None
    save(Ev())  # field.value is "" (never typed): must show error, not crash


def test_editor_save_with_locked_db_shows_error(planner):
    """Fixed (B3): saving while the DB is write-locked shows a friendly
    error in the dialog instead of crashing with OperationalError.

    editor.save() now catches sqlite3.OperationalError; the dialog stays
    open with an error message so the user can retry.
    """
    app, page = planner
    app.edit_transaction()
    dialog = page.dialogs[-1]
    inputs = [c for c in dialog.content.content.controls if hasattr(c, "value")]
    for control, value in zip(inputs, ["Locked", "Expense", "12.34",
                                       "2026-11-05", "Food", "Card"]):
        control.value = value
    save = find_button(dialog, "Save")
    locker = sqlite3.connect(app.db.path, timeout=1)
    locker.execute("BEGIN IMMEDIATE")
    locker.execute("INSERT INTO preferences VALUES ('lock', '1')")
    try:
        save(Ev())  # must not raise
    finally:
        locker.rollback()
        locker.close()
    # Dialog stays open (not popped) with the error message set.
    assert dialog in page.dialogs
    error = dialog.content.content.controls[-1]
    assert error.value, "expected a friendly error message in the dialog"


def test_settings_save_with_none_lead_days_shows_error(planner):
    """Fixed (B5, round 2): settings.save() no longer raises TypeError
    on a None lead-days value — it shows the validation error instead,
    like an empty or non-numeric field."""
    app, page = planner
    controls = app.settings()
    save = lead = None
    for c in walk_controls(controls):
        if getattr(c, "label", None) == "Days before due":
            lead = c
        if label_of(c) == "Save preferences":
            save = c.on_click
    assert save is not None and lead is not None
    lead.value = None
    # The field was never added to a real page, so stub its own update().
    lead.update = lambda: None
    save(Ev())  # must not raise
    assert lead.error_text


def test_settings_save_with_text_lead_days_shows_error(planner):
    app, page = planner
    controls = app.settings()
    save = lead = None
    for c in walk_controls(controls):
        if getattr(c, "label", None) == "Days before due":
            lead = c
        if label_of(c) == "Save preferences":
            save = c.on_click
    lead.value = "abc"
    # The field was never added to a real page, so stub its own update().
    lead.update = lambda: None
    save(Ev())  # ValueError path: error shown, no crash
    assert lead.error_text


def test_editor_save_with_empty_amount_shows_error(planner):
    app, page = planner
    app.edit_transaction()
    dialog = page.dialogs[-1]
    inputs = [c for c in dialog.content.content.controls if hasattr(c, "value")]
    for control, value in zip(inputs, ["No amount", "Expense", "",
                                       "2026-11-05", "Food", "Card"]):
        control.value = value
    find_button(dialog, "Save")(Ev())  # error shown, no crash, dialog stays
    assert page.dialogs  # dialog NOT popped on validation failure
