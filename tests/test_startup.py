"""Startup failure-point tests: the app must fail safe, not crash on launch."""

import json
import sqlite3

import pytest

from conftest import FakePage
from src.app import Planner
from src.database import Database


def test_startup_with_corrupt_settings_json(tmp_path):
    # Fixed (B2): corrupt settings JSON falls back to the defaults;
    # startup succeeds instead of raising.
    path = tmp_path / "s.sqlite3"
    db = Database(path, month="2026-11")
    with db.connect() as conn:
        conn.execute("INSERT OR REPLACE INTO preferences VALUES ('language', '{\"broken\"')")
        conn.execute("INSERT OR REPLACE INTO preferences VALUES ('currency', '\"USD\"')")
    app = Planner(FakePage(), Database(path, month="2026-11"))
    assert app.language == "en"
    assert app.currency == "USD"
    app.render()  # must not raise


def test_startup_with_unknown_currency_setting(tmp_path):
    # Fixed (B2): an unknown saved currency falls back to USD on startup.
    path = tmp_path / "s.sqlite3"
    db = Database(path, month="2026-11")
    db.set_setting("currency", "XXX")
    app = Planner(FakePage(), Database(path, month="2026-11"))
    assert app.currency == "USD"


def test_startup_with_unknown_language_setting(tmp_path):
    # Fixed (B2): an unknown saved language falls back to English on
    # startup instead of crashing render().
    path = tmp_path / "s.sqlite3"
    db = Database(path, month="2026-11")
    db.set_setting("language", "xx")
    app = Planner(FakePage(), Database(path, month="2026-11"))
    assert app.language == "en"
    app.render()  # must not raise


def test_startup_with_missing_tables_recovers(tmp_path):
    """A DB file with schema but a dropped table should be re-created by init."""
    path = tmp_path / "s.sqlite3"
    db = Database(path, month="2026-11")
    with db.connect() as conn:
        conn.execute("DROP TABLE subscriptions")
    recovered = Database(path, month="2026-11")  # CREATE TABLE IF NOT EXISTS
    assert recovered.rows("subscriptions") == []


def test_startup_with_corrupt_db_file(tmp_path):
    """Fixed (round 2): startup recovers from a corrupt database file
    (timestamped backup + fresh seeded database) instead of raising."""
    path = tmp_path / "bad.sqlite3"
    path.write_bytes(b"garbage" * 1000)
    db = Database(path, month="2026-11")
    assert len(db.rows("transactions", "2026-11")) == 8
    assert list(tmp_path.glob("bad.sqlite3.corrupt-*"))


def test_startup_twice_same_file(tmp_path):
    path = tmp_path / "s.sqlite3"
    first = Database(path, month="2026-11")
    second = Database(path, month="2026-11")  # already initialized: no double seed
    assert len(second.rows("transactions", "2026-11")) == 8
    assert len(first.rows("transactions", "2026-11")) == 8


def test_default_path_respects_env_var(tmp_path, monkeypatch):
    monkeypatch.setenv("FLET_APP_STORAGE_DATA", str(tmp_path))
    from src.database import default_path
    assert default_path() == tmp_path / "budget.sqlite3"
