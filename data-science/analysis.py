"""
Monthly Budget Planner — data-science starter analysis
========================================================

Semester-1 (BSDS, Virtual University) starter project by Muhammad Hamza.
Loads the demo transactions exported from the app (transactions_demo.csv),
then shows:

1. Category breakdown of spending
2. Daily burn rate (spending per day)
3. Month-over-month comparison (Nov 2026 vs Oct 2026 demo totals)
4. A simple anomaly detector (z-score + IQR on daily spend)
5. A next-month spending forecaster (linear trend + moving average)

IMPORTANT: the forecaster is a Semester-1 STARTER MODEL, not a
production ML model. It is a straight line / moving average fitted to
8 transactions in one demo month. With real data over several months
it can be replaced by a proper time-series model in later semesters.

Run:
    pip install -r requirements.txt
    python analysis.py

Outputs: printed tables + charts saved to output/category.png and
output/daily.png
"""

from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # no display needed — save charts to files
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

HERE = Path(__file__).parent
CSV_PATH = HERE / "transactions_demo.csv"
OUT = HERE / "output"
OUT.mkdir(exist_ok=True)

# Demo comparison month (same figures as the app's Analytics tab).
PREV_MONTH = {"month": "2026-10", "income": 3400.0, "expenses": 1985.0}


def load_transactions(path=CSV_PATH) -> pd.DataFrame:
    """Load the clean CSV exported from the app.

    Columns: date, amount_usd, currency, exchange_rate, category,
    payment_method, type, description
    """
    df = pd.read_csv(path, parse_dates=["date"])
    df["amount_usd"] = pd.to_numeric(df["amount_usd"])
    df["category"] = df["category"].fillna("Income")
    return df


def main() -> None:
    df = load_transactions()
    expenses = df[df["type"] == "Expense"].copy()
    income = df[df["type"] == "Income"]["amount_usd"].sum()
    total_expenses = expenses["amount_usd"].sum()
    net = income - total_expenses

    print("== Monthly Budget Planner — demo month (2026-11) ==")
    print(f"Income:   ${income:,.2f}")
    print(f"Expenses: ${total_expenses:,.2f}")
    print(f"Net:      ${net:,.2f}  (savings rate {net / income * 100:.2f}%)")
    print(f"Rows: {len(df)} transactions")
    print()

    # 1. Category breakdown -------------------------------------------
    by_category = expenses.groupby("category")["amount_usd"].sum().sort_values(ascending=False)
    print("== 1. Spending by category ==")
    print(by_category.to_string())
    print(f"Top category: {by_category.index[0]} (${by_category.iloc[0]:,.2f})")
    by_category.plot(kind="bar", title="Spending by category (USD)")
    plt.ylabel("USD")
    plt.tight_layout()
    plt.savefig(OUT / "category.png")
    plt.close()
    print("Chart saved: output/category.png")
    print()

    # 2. Daily burn rate ----------------------------------------------
    days = pd.date_range("2026-11-01", "2026-11-30", freq="D")
    daily = (
        expenses.groupby("date")["amount_usd"]
        .sum()
        .reindex(days, fill_value=0.0)
    )
    elapsed = int(expenses["date"].dt.day.max())
    avg_daily = total_expenses / elapsed
    projected = avg_daily * 30
    print("== 2. Daily burn rate ==")
    print(f"Days with spending in demo: {elapsed} (last expense day: Nov {elapsed})")
    print(f"Average daily spend: ${avg_daily:,.2f}")
    print(f"Projected month-end spend: ${projected:,.2f} (avg daily x 30 days)")
    daily.plot(kind="bar", title="Daily burn rate — Nov 2026 (USD per day)")
    plt.ylabel("USD")
    plt.tight_layout()
    plt.savefig(OUT / "daily.png")
    plt.close()
    print("Chart saved: output/daily.png")
    print()

    # 3. Month over month ---------------------------------------------
    mom = (total_expenses - PREV_MONTH["expenses"]) / PREV_MONTH["expenses"] * 100
    mom_income = (income - PREV_MONTH["income"]) / PREV_MONTH["income"] * 100
    print("== 3. Month over month (demo) ==")
    print(f"Oct 2026 expenses: ${PREV_MONTH['expenses']:,.2f} -> Nov: ${total_expenses:,.2f} ({mom:+.1f}%)")
    print(f"Oct 2026 income:   ${PREV_MONTH['income']:,.2f} -> Nov: ${income:,.2f} ({mom_income:+.1f}%)")
    print("Inflation note: spending grew faster than income this month.")
    print()

    # 4. Anomaly detector — z-score + IQR on daily spend -------------
    mean, std = daily.mean(), daily.std(ddof=1)
    z = (daily - mean) / std if std else pd.Series(0.0, index=daily.index)
    # IQR on days with spending only — most days are $0, so the IQR of
    # all 30 days would put the upper fence at $0 and flag everything.
    nonzero = daily[daily > 0]
    q1, q3 = nonzero.quantile(0.25), nonzero.quantile(0.75)
    iqr_upper = q3 + 1.5 * (q3 - q1)
    anomalies = daily[(z.abs() > 2) | (daily > iqr_upper)]
    print("== 4. Anomaly detector (z-score > 2, or above IQR upper fence) ==")
    print(f"Daily spend: mean ${mean:,.2f}, std ${std:,.2f}, IQR upper fence ${iqr_upper:,.2f}")
    if len(anomalies):
        for day, amount in anomalies.items():
            print(f"  ANOMALY {day.date()}: ${amount:,.2f} (z = {z[day]:+.2f})")
    else:
        print("  No anomalies found.")
    print("  (Rent on Nov 3 is the expected large fixed bill — in a real")
    print("   dataset, flagging fixed bills separately avoids false alarms.)")
    print()

    # 5. Next-month forecaster — STARTER MODEL ------------------------
    # (a) Moving average: average daily spend x 30 days.
    # (b) Linear trend: fit a line to cumulative spend vs day, read it at day 30
    #     of next month. With one demo month this is illustrative only.
    day_numbers = np.arange(1, 31)
    cumulative = daily.cumsum().to_numpy()
    slope, intercept = np.polyfit(day_numbers, cumulative, 1)
    trend_forecast = slope * 30 + intercept
    print("== 5. Next-month spending forecaster (STARTER model) ==")
    print(f"Moving-average forecast: ${projected:,.2f}")
    print(f"Linear-trend forecast:   ${trend_forecast:,.2f} "
          f"(cumulative spend grows ~${slope:,.2f}/day)")
    print("These are Semester-1 starter forecasts, not production ML.")
    print("With several months of real data, fit a proper time-series")
    print("model (e.g. seasonal / ARIMA) in Semester 4.")
    print()
    print("Done. Charts in output/.")


if __name__ == "__main__":
    main()
