"""Analytics failure-point tests: empty data, edge months, anomalies, forecast."""

from datetime import date

import pytest

from src.analytics import (analyze, bill_alerts, categories, due_date,
                           month_shift, totals)


def row(day, amount, kind="Expense", category="Groceries", ident=1):
    return {"id": ident, "date": f"2026-11-{day:02}", "amount_usd_cents": amount,
            "category": category, "type": kind, "description": "x"}


def test_totals_seed_month(db):
    entries = db.rows("transactions", "2026-11")
    assert totals(entries) == (355000, 213100, 141900)


def test_totals_empty():
    assert totals([]) == (0, 0, 0)


def test_totals_only_income():
    assert totals([row(1, 5000, "Income", "Salary")]) == (5000, 0, 5000)


def test_totals_only_expenses():
    assert totals([row(1, 5000)]) == (0, 5000, -5000)


def test_totals_ignores_unknown_type():
    entries = [row(1, 5000), dict(row(2, 7000), type="Transfer")]
    assert totals(entries) == (0, 5000, -5000)


def test_totals_missing_field_raises():
    with pytest.raises(KeyError):
        totals([{"type": "Expense"}])


def test_categories_empty_and_uncategorized():
    assert categories([]) == {}
    assert categories([dict(row(1, 100), category="")]) == {"Uncategorized": 100}
    assert categories([dict(row(1, 100), category=None)]) == {"Uncategorized": 100}


def test_categories_sorted_descending():
    out = categories([row(1, 100, category="A"), row(2, 300, category="B"),
                      row(3, 200, category="C")])
    assert list(out) == ["B", "C", "A"]


def test_month_shift_basics():
    assert month_shift("2026-11", 1) == "2026-12"
    assert month_shift("2026-12", 1) == "2027-01"
    assert month_shift("2026-01", -1) == "2025-12"
    assert month_shift("2026-11", -12) == "2025-11"
    assert month_shift("2026-11", 0) == "2026-11"


@pytest.mark.parametrize("bad", ["2026-13", "2026-00", "2026", "11-2026", "abc",
                                 "", "2026-11-01", "99999-01"])
def test_month_shift_invalid_input(bad):
    with pytest.raises((ValueError, IndexError)):
        month_shift(bad, 1)


def test_month_shift_silently_normalizes_invalid_month():
    # 2026-13 is not a real month; it must not silently become 2027-01.
    with pytest.raises(ValueError):
        month_shift("2026-13", 0)


def test_due_date_clamps_to_month_end():
    assert due_date("2026-02", 31) == date(2026, 2, 28)
    assert due_date("2024-02", 31) == date(2024, 2, 29)  # leap year
    assert due_date("2026-11", 30) == date(2026, 11, 30)


@pytest.mark.parametrize("bad_month,bad_day", [("2026-13", 5), ("2026-00", 5),
                                               ("abc", 5), ("2026-11", 0),
                                               ("2026-11", -1)])
def test_due_date_invalid(bad_month, bad_day):
    with pytest.raises((ValueError, TypeError)):
        due_date(bad_month, bad_day)


def test_analyze_empty_month():
    out = analyze([], "2026-11", today=date(2026, 11, 15))
    assert out["categories"] == {}
    assert out["burn"] == 0  # no spending so far: 0/day is the honest value
    assert out["month_over_month"] is None
    assert out["anomalies"] == []
    assert out["forecast"] is None


def test_analyze_no_income_no_division_by_zero():
    entries = [row(1, 5000), row(2, 3000)]
    out = analyze(entries, "2026-11", today=date(2026, 11, 15))
    assert out["burn"] == round(8000 / 15)


def test_analyze_future_month_burn_is_none():
    entries = [row(1, 5000)]
    out = analyze(entries, "2027-06", today=date(2026, 11, 15))
    assert out["burn"] is None


def test_analyze_past_month_uses_full_month_days():
    entries = [dict(row(d, 1000), date=f"2026-10-{d:02}") for d in range(1, 31)]
    out = analyze(entries, "2026-10", today=date(2026, 11, 15))
    assert out["burn"] == round(30000 / 31)


def test_analyze_month_over_month_none_without_prior():
    entries = [row(1, 5000)]
    out = analyze(entries, "2026-11", today=date(2026, 11, 15))
    assert out["month_over_month"] is None


def test_analyze_month_over_month_with_prior():
    prior = [dict(row(1, 10000, "Income", "Salary", ident=10), date="2026-10-01"),
             dict(row(2, 4000, ident=11), date="2026-10-02")]
    current = [dict(row(1, 12000, "Income", "Salary", ident=20), date="2026-11-01"),
               dict(row(2, 5000, ident=21), date="2026-11-02")]
    out = analyze(prior + current, "2026-11", today=date(2026, 11, 15))
    assert out["month_over_month"] == (2000, 1000, 1000)


def test_analyze_anomaly_flags_lone_big_expense():
    # Fixed (B12, round 2): Rent $1,050 IS flagged now — it is the only
    # Housing expense, but it is >= 2x the median expense across all
    # categories ($33,275 median -> $66,550 bar), so the new rule catches
    # what the old peer-only rule could never see.
    entries = [row(3, 105000, category="Housing", ident=1),
               row(8, 34550, category="Groceries", ident=2),
               row(9, 30000, category="Groceries", ident=3),
               row(10, 32000, category="Groceries", ident=4)]
    out = analyze(entries, "2026-11", today=date(2026, 11, 15))
    assert [r["id"] for r in out["anomalies"]] == [1]


def test_analyze_anomaly_flags_big_outlier_with_peers():
    entries = [row(1, 10000, category="Food", ident=1),
               row(2, 11000, category="Food", ident=2),
               row(3, 50000, category="Food", ident=3)]  # >= 2x median, >= $50
    out = analyze(entries, "2026-11", today=date(2026, 11, 15))
    assert [r["id"] for r in out["anomalies"]] == [3]


def test_analyze_anomaly_below_50_dollar_floor_not_flagged():
    entries = [row(1, 1000, category="Food", ident=1),
               row(2, 1000, category="Food", ident=2),
               row(3, 4999, category="Food", ident=3)]  # 4.9x median but < $50
    out = analyze(entries, "2026-11", today=date(2026, 11, 15))
    assert out["anomalies"] == []


def test_analyze_forecast_uses_prior_months():
    prior = [dict(row(1, 10000, "Income", "Salary", ident=10), date="2026-10-01"),
             dict(row(2, 4000, ident=11), date="2026-10-02")]
    current = [dict(row(1, 12000, "Income", "Salary", ident=20), date="2026-11-01"),
               dict(row(2, 5000, ident=21), date="2026-11-02")]
    out = analyze(prior + current, "2026-11", today=date(2026, 11, 15))
    assert out["forecast"] == (10000, 4000, 6000)
    assert out["forecast_month"] == "2026-12"


def test_analyze_huge_numbers():
    entries = [row(1, 10**12, "Income", "Salary", ident=1),
               row(2, 10**12, ident=2)]
    out = analyze(entries, "2026-11", today=date(2026, 11, 15))
    assert out["burn"] == round(10**12 / 15)


def test_analyze_invalid_month_raises():
    with pytest.raises((ValueError, TypeError)):
        analyze([row(1, 100)], "2026-13", today=date(2026, 11, 15))


def test_analyze_entry_with_bad_date():
    entries = [dict(row(1, 100), date="not-a-date")]
    out = analyze(entries, "2026-11", today=date(2026, 11, 15))
    assert out["categories"] == {}  # bad date must not land in the month


def test_bill_alerts_basic():
    bills = [{"id": 1, "name": "Rent", "amount": 105000, "day": 3},
             {"id": 2, "name": "Net", "amount": 6000, "day": 20}]
    alerts = bill_alerts(bills, set(), today=date(2026, 11, 1), horizon=7)
    assert [a[2]["name"] for a in alerts] == ["Rent"]


def test_bill_alerts_paid_bill_not_alerted():
    bills = [{"id": 1, "name": "Rent", "amount": 105000, "day": 3}]
    assert bill_alerts(bills, {(1, "2026-11")}, today=date(2026, 11, 1)) == []


def test_bill_alerts_overdue_included():
    bills = [{"id": 1, "name": "Rent", "amount": 105000, "day": 3}]
    alerts = bill_alerts(bills, set(), today=date(2026, 11, 10), horizon=7)
    assert alerts and alerts[0][0] == -7  # 7 days overdue


def test_bill_alerts_next_month_included():
    bills = [{"id": 1, "name": "Rent", "amount": 105000, "day": 3}]
    alerts = bill_alerts(bills, set(), today=date(2026, 11, 28), horizon=7)
    assert any(a[2]["name"] == "Rent" and a[1].month == 12 for a in alerts)


def test_bill_alerts_day_31_in_february():
    bills = [{"id": 1, "name": "X", "amount": 100, "day": 31}]
    alerts = bill_alerts(bills, set(), today=date(2026, 2, 25), horizon=7)
    assert alerts and alerts[0][1] == date(2026, 2, 28)


def test_bill_alerts_bad_day():
    bills = [{"id": 1, "name": "X", "amount": 100, "day": 99}]
    # day 99 is silently clamped to month end instead of raising.
    alerts = bill_alerts(bills, set(), today=date(2026, 11, 25), horizon=7)
    assert alerts and alerts[0][1] == date(2026, 11, 30)
