"""Section postings and monetary rounding for local profiles."""
from calendar import monthrange
from decimal import Decimal, ROUND_HALF_UP
import re

CATEGORIES = {
    "presets": "", "bills": "Bills", "subscriptions": "Subscriptions",
    "paychecks": "Paycheck Planner", "debts": "Debt Payoff", "goals": "Savings Goals",
    "accounts": "Net Worth",
}
MONEY_FIELDS = {"amount", "amount_minor", "target", "essentials", "savings", "other"}


def due_date(day, month):
    year, number = map(int, month.split("-"))
    return f"{month}-{min(day, monthrange(year, number)[1]):02}"


def posting(table, row, month):
    category = CATEGORIES[table] if table != "presets" else row["section"].rsplit("/", 1)[-1]
    income = (table == "paychecks" or (table == "accounts" and row["type"] == "Asset")
              or (table == "presets" and re.search("client invoice|sales invoice|income records|tax refund", category, re.I)))
    return (
        row.get("date") or due_date(row.get("day", 1), row.get("month", month)),
        row.get("amount", 0), category, "Other",
        "Income" if income else "Expense", row["name"],
    )


def months_until(deadline, month):
    y, m = map(int, month.split("-"))
    end_year, end_month = map(int, deadline.split("-"))
    return (end_year - y) * 12 + end_month - m


def monthly_target(remaining, deadline, month):
    # Exact remaining-months math: two calendar months out spreads over
    # 2 months (800 -> 400/month, not 267). Current/past target is due now.
    if not deadline:
        return 0
    months = max(1, months_until(deadline, month))
    return (max(0, remaining) + months - 1) // months


def convert_minor(value, rate):
    amount = int((Decimal(value) * rate).to_integral_value(rounding=ROUND_HALF_UP))
    if amount < 0 or amount > 100_000_000_000:
        raise ValueError("The converted amount is outside the supported range.")
    return amount
