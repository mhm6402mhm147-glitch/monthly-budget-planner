"""Monthly analytics in USD cents with a simple, explainable forecast."""

from calendar import monthrange
from bisect import bisect_left
from collections import defaultdict
from datetime import date
from statistics import median, mean
import re

_MONTH_RE = re.compile(r"^(\d{4})-(\d{2})$")


def _parse_month(month):
    """Strict YYYY-MM validation: "2026-13", "11-2026" and "bad" raise
    ValueError instead of being silently normalised (B6). Years are
    bounded to 1000-9998, matching the database date validation, so a
    shifted month can never produce "10000-01" (R3-7)."""
    match = _MONTH_RE.match(month) if isinstance(month, str) else None
    if not match:
        raise ValueError(f"Invalid month: {month!r} (expected YYYY-MM)")
    year, number = int(match.group(1)), int(match.group(2))
    if not 1000 <= year <= 9998 or not 1 <= number <= 12:
        raise ValueError(f"Invalid month: {month!r} (year 1000-9998, month 01-12)")
    return year, number


def _peer_threshold(sorted_amounts, amount):
    """2x the median of ``sorted_amounts`` with one occurrence of
    ``amount`` (the row itself) removed, or None when fewer than 2
    peers remain. O(log n). The doubled median is returned directly
    (rather than median then x2) so an even peer count does not lose
    precision to a /2 then *2 round trip."""
    n = len(sorted_amounts)
    if n < 3:
        return None
    index = bisect_left(sorted_amounts, amount)
    if index >= n or sorted_amounts[index] != amount:
        # Defensive fallback (cannot happen for rows taken from the
        # same category): median of the whole list.
        if n % 2:
            return 2 * sorted_amounts[n // 2]
        return sorted_amounts[n // 2 - 1] + sorted_amounts[n // 2]
    peers = n - 1

    def peer_at(position):
        return (
            sorted_amounts[position]
            if position < index
            else sorted_amounts[position + 1]
        )

    if peers % 2:
        return 2 * peer_at(peers // 2)
    return peer_at(peers // 2 - 1) + peer_at(peers // 2)


def month_shift(month, offset):
    if not isinstance(offset, int) or isinstance(offset, bool):
        raise ValueError(f"Invalid offset: {offset!r}")
    year, number = _parse_month(month)
    year, zero_based = divmod(year * 12 + number - 1 + offset, 12)
    if not 1000 <= year <= 9998:
        raise ValueError(f"Month shift out of range: {month!r} + {offset}")
    return f"{year:04}-{zero_based + 1:02}"


def totals(entries):
    income = sum(row["amount_usd_cents"] for row in entries if row["type"] == "Income")
    expenses = sum(
        row["amount_usd_cents"] for row in entries if row["type"] == "Expense"
    )
    return income, expenses, income - expenses


def categories(entries):
    spent = defaultdict(int)
    for row in entries:
        if row["type"] == "Expense":
            spent[row["category"] or "Uncategorized"] += row["amount_usd_cents"]
    return dict(sorted(spent.items(), key=lambda item: (-item[1], item[0])))


def due_date(month, day):
    year, number = _parse_month(month)
    return date(year, number, min(day, monthrange(year, number)[1]))


def bill_alerts(bills, paid, today=None, horizon=7):
    today = today or date.today()
    month = today.isoformat()[:7]
    alerts = []
    for current in (month, month_shift(month, 1)):
        for row in bills:
            if (row["id"], current) not in paid:
                due = due_date(current, row["day"])
                days = (due - today).days
                if days <= horizon:
                    alerts.append((days, due, row))
    return sorted(alerts, key=lambda item: (item[0], item[2]["name"]))


def analyze(entries, month, today=None, budgets=None):
    """Analyse one month. ``budgets`` is an optional mapping of
    category name -> budget in USD cents, used by the anomaly rules."""
    _parse_month(month)
    today = today or date.today()
    current = today.isoformat()[:7]
    groups = defaultdict(list)
    for row in entries:
        groups[row["date"][:7]].append(row)
    selected = groups[month]
    income, expenses, net = totals(selected)
    days = (
        due_date(month, 31).day
        if month < current
        else today.day
        if month == current
        else 0
    )
    elapsed_expense = totals(
        [row for row in selected if row["date"] <= today.isoformat()]
    )[1]
    burn = round(elapsed_expense / days) if days else None
    prior_month = month_shift(month, -1) if month != "1000-01" else None
    prior = totals(groups[prior_month]) if prior_month and groups[prior_month] else None
    delta = (
        tuple(
            value - previous for value, previous in zip((income, expenses, net), prior)
        )
        if prior
        else None
    )
    groups_by_category = defaultdict(list)
    for row in selected:
        if row["type"] == "Expense":
            groups_by_category[row["category"]].append(row)
    # An expense is unusual if it is large by any of three rules (B12):
    #  1. >= max($50, 2x the median of its same-category peers) — the
    #     original rule, which needs >= 2 peers in the category;
    #  2. >= max($50, 2x the median expense across ALL categories) —
    #     catches a lone big expense such as Rent $1,050, the only
    #     Housing expense, which rule 1 could never flag;
    #  3. >= max($50, 2x its category budget), when budgets are given.
    # The $50 floor (5,000 cents) keeps small amounts unflagged even
    # when they are several times the median.
    all_expenses = sorted(
        row["amount_usd_cents"] for row in selected if row["type"] == "Expense"
    )
    all_median = median(all_expenses) if all_expenses else 0
    budgets = budgets or {}
    anomalies = []
    for rows in groups_by_category.values():
        # Rule 1 needs the median of each row's same-category peers.
        # The old code rebuilt that peer list (and re-sorted it, via
        # median) for every row: O(n^2 log n) per category, which took
        # 11 seconds on the analytics screen with 10,000 expenses in
        # one category (R3-13). Instead, sort the category once and
        # derive each row's peer median in O(log n): the peer list is
        # the sorted list with one occurrence of the row's own amount
        # removed, and the median of that list is found by index
        # arithmetic (no slicing, no re-sort).
        amounts = sorted(row["amount_usd_cents"] for row in rows)
        for row in rows:
            amount = row["amount_usd_cents"]
            threshold = _peer_threshold(amounts, amount)
            flagged = (
                threshold is not None and amount >= max(5000, threshold)
            ) or amount >= max(5000, 2 * all_median)
            if not flagged:
                budget = budgets.get(row["category"])
                flagged = (
                    budget is not None and amount >= max(5000, 2 * budget)
                )
            if flagged:
                anomalies.append(row)
    # Use up to three preceding completed months with entries. With no history,
    # fall back to the selected month as a preliminary baseline.
    completed = [
        key
        for key in sorted(groups, reverse=True)
        if key < current and key <= month and groups[key]
    ][:3]
    bases = [totals(groups[key]) for key in completed] or (
        [(income, expenses, net)] if selected else []
    )
    forecast = (
        tuple(round(mean(row[index] for row in bases)) for index in range(2))
        if bases
        else None
    )
    if forecast:
        forecast = (*forecast, forecast[0] - forecast[1])
    return {
        "categories": categories(selected),
        "burn": burn,
        "month_over_month": delta,
        "anomalies": anomalies,
        "forecast": forecast,
        # There is no month after 9998-12 (the supported range ends
        # there): label the forecast with the same month instead of
        # producing the invalid "9999-01" (R3-7).
        "forecast_month": month_shift(month, 1) if month != "9998-12" else month,
    }
