"""Monthly analytics in USD cents with a simple, explainable forecast."""

from calendar import monthrange
from collections import defaultdict
from datetime import date
from statistics import median, mean


def month_shift(month, offset):
    year, number = map(int, month.split("-"))
    year, zero_based = divmod(year * 12 + number - 1 + offset, 12)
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
    year, number = map(int, month.split("-"))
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


def analyze(entries, month, today=None):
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
    prior_month = month_shift(month, -1)
    prior = totals(groups[prior_month]) if groups[prior_month] else None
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
    anomalies = []
    for rows in groups_by_category.values():
        for row in rows:
            peers = [
                entry["amount_usd_cents"] for entry in rows if entry["id"] != row["id"]
            ]
            if len(peers) >= 2 and row["amount_usd_cents"] >= max(
                5000, 2 * median(peers)
            ):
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
        "forecast_month": month_shift(month, 1),
    }
