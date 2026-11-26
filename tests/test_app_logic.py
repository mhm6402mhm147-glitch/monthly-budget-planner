"""App-logic failure-point tests: icons, routes, month handling, settings, money."""

import flet as ft
import pytest

from conftest import FakePage
from src.app import PRIMARY, SECONDARY, Planner
from src.i18n import LANGUAGES
from src.rates import FIXED


def test_all_icons_exist_in_flet():
    import re
    from pathlib import Path
    src = (Path(__file__).resolve().parents[1] / "src" / "app.py").read_text()
    names = sorted(set(re.findall(r"ft\.Icons\.([A-Z0-9_]+)", src)))
    assert names, "no icons found in app.py"
    missing = [n for n in names if not hasattr(ft.Icons, n)]
    assert not missing, f"icons missing from flet {ft.Icons}: {missing}"


def test_footer_is_exactly_four_routes():
    assert [r for r, _, _ in PRIMARY] == ["dashboard", "transactions",
                                          "settings", "budgets"]


def test_all_routes_render(planner):
    app, page = planner
    for route, _label, _icon in list(PRIMARY) + list(SECONDARY):
        app.active = route
        app.render()  # must not raise
        assert page.controls, route


def test_unknown_route_raises(planner):
    app, page = planner
    app.active = "nonexistent"
    with pytest.raises(KeyError):
        app.render()


@pytest.mark.parametrize("route", ["dashboard", "transactions", "budgets", "bills",
                                   "subscriptions", "paychecks", "debts", "goals",
                                   "accounts", "food", "analytics", "settings"])
def test_each_screen_renders_with_empty_db(empty_db, route):
    page = FakePage()
    app = Planner(page, empty_db)
    app.active = route
    app.render()


def test_month_shift_bounds(planner):
    app, _ = planner
    app.month = "2026-11"
    app.shift(1)
    assert app.month == "2026-12"
    app.shift(-1)
    assert app.month == "2026-11"
    app.month = "9998-12"
    app.shift(1)  # must not go past 9998
    assert app.month == "9998-12"
    app.month = "1000-01"
    app.shift(-1)
    assert app.month == "1000-01"


def test_month_title_all_languages(planner):
    app, _ = planner
    for lang in LANGUAGES:
        app.language = lang
        assert app.month_title("2026-11")


def test_money_all_currencies_all_languages(planner):
    app, _ = planner
    for lang in LANGUAGES:
        app.language = lang
        for code in FIXED:
            app.currency = code
            app.quote = app.rates.quote(code)
            assert app.money(355000), (lang, code)
            assert app.money(0), (lang, code)
            assert app.money(-141900), (lang, code)


def test_money_unknown_currency_falls_back(planner):
    # Fixed (B2): an unknown display currency no longer crashes render()
    # with KeyError; Rates.quote falls back to the USD rate.
    app, _ = planner
    app.currency = "XXX"
    app.render()  # must not raise
    assert app.quote["rate"] == 1


def test_money_unknown_language_raises(planner):
    app, _ = planner
    app.language = "xx"
    with pytest.raises(Exception):
        app.money(1000)


def test_planner_init_unknown_language_in_db(db):
    # Fixed (B2): a bad saved language falls back to English on startup
    # instead of crashing render().
    db.set_setting("language", "xx")
    page = FakePage()
    app = Planner(page, db)
    assert app.language == "en"
    assert db.setting("language") == "en"
    app.render()  # must not raise


def test_planner_init_unknown_currency_in_db(db):
    # Fixed (B2): a bad saved currency falls back to USD on startup
    # instead of raising KeyError.
    db.set_setting("currency", "XXX")
    page = FakePage()
    app = Planner(page, db)
    assert app.currency == "USD"
    assert db.setting("currency") == "USD"


def test_planner_init_corrupt_language_json(db):
    # Fixed (B2): a corrupt (non-JSON) language preference falls back to
    # English instead of raising on startup.
    with db.connect() as conn:
        conn.execute("INSERT OR REPLACE INTO preferences VALUES ('language', 'not-json')")
    page = FakePage()
    app = Planner(page, db)
    assert app.language == "en"
    app.render()  # must not raise


def test_dashboard_with_zero_income_does_not_divide(planner):
    app, page = planner
    app.db.reset("2026-11")
    with app.db.connect() as conn:
        conn.execute("DELETE FROM transactions WHERE type = 'Income'")
    app.active = "dashboard"
    app.render()


def test_dashboard_with_huge_amounts(planner):
    app, _ = planner
    from conftest import tx
    app.db.save("transactions", tx(desc="huge", amount=10**12, kind="Income",
                                   date="2026-11-01"))
    app.active = "dashboard"
    app.render()
    app.active = "analytics"
    app.render()


def test_transactions_search_with_special_chars(planner):
    app, _ = planner
    app.query = "'; DROP TABLE -- ☕"
    app.active = "transactions"
    app.render()
    app.query = "💰"
    app.render()


def test_settings_lead_days_validation(planner):
    app, page = planner
    app.active = "settings"
    app.render()
    # A non-numeric lead-days value falls back to 7 instead of crashing
    # bill alerts (B2).
    app.db.set_setting("bill_lead_days", "seven")
    app2 = Planner(FakePage(), app.db)
    assert app2.lead_days == 7
    app2.alerts()  # must not raise


def test_net_values_with_no_accounts(empty_db):
    page = FakePage()
    app = Planner(page, empty_db)
    assert app.net_values() == (0, 0, 0)


def test_targets_with_zero_target_does_not_crash(empty_db, monkeypatch):
    page = FakePage()
    app = Planner(page, empty_db)
    # Simulate a corrupt/legacy row with target 0 (DB CHECK normally forbids it).
    monkeypatch.setattr(
        app.db, "rows",
        lambda table, month=None: ([{"id": 1, "name": "X", "amount": 0, "target": 0}]
                                   if table == "debts" else []))
    app.active = "debts"
    app.render()  # progress = (0 - 0) / 0 -> must not raise ZeroDivisionError


def test_challenge_renders(planner):
    app, _ = planner
    app.active = "goals"
    app.render()


def test_food_renders_with_bad_grocery_bought_flag(empty_db, monkeypatch):
    page = FakePage()
    app = Planner(page, empty_db)
    real_rows = app.db.rows

    def rows(table, month=None):
        if table == "groceries":
            return [{"id": 1, "month": "2026-11", "name": "X", "amount": 100,
                     "qty": 2, "bought": 2}]  # bought=2: not 0/1 (DB CHECK forbids)
        return real_rows(table, month)

    monkeypatch.setattr(app.db, "rows", rows)
    app.active = "food"
    app.render()
