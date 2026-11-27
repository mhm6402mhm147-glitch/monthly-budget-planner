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

    # 6. Two-year history, YoY inflation + World Bank CPI, 12-month ----
    # forecast (mirrors the app's History and Forecast tabs, same
    # formula and same demo figures — see utils/forecast.ts).
    run_history_forecast()
    print()
    print("Done. Charts in output/.")


# --- Section 6 helpers (two-year demo history, YoY, CPI, forecast) ---

# Jan-Oct 2026 demo variation (index 0 = January), mirroring the app's
# demoData.ts exactly. November 2026 is the 8 demo rows in the CSV.
# October sums to income $3,400 / expenses $1,985, matching the
# Analytics demo comparison month.
DEMO_2026_VARIATION = {
    "freelance": [280, 320, 250, 410, 300, 360, 290, 380, 340, 200],
    "groceries": [340, 355, 330, 365, 345, 370, 335, 360, 350, 320.50],
    "utilities": [155, 170, 148, 162, 158, 175, 150, 168, 160, 145.23],
    "fuel": [150, 165, 155, 170, 160, 175, 148, 162, 158, 150],
    "personal": [85, 95, 80, 110, 90, 100, 75, 105, 88, 0],
}


def build_demo_history() -> pd.DataFrame:
    """Two years of DEMO monthly totals (not real data).

    Current year 2026: detailed transactions per month (the CSV holds
    November; Jan-Oct are rebuilt from the same per-month tables the
    app uses). Previous year 2025: TOTALS ONLY — income ~96% and
    expenses ~95% of the same month in 2026, i.e. ~4-5% YoY inflation.
    """
    rows = []
    v = DEMO_2026_VARIATION
    for m in range(1, 11):
        i = m - 1
        income = 3200 + v["freelance"][i]
        expenses = (
            1050 + v["groceries"][i] + v["utilities"][i] + v["fuel"][i]
            + 319.27 + v["personal"][i]
        )
        rows.append({"month": f"2026-{m:02d}", "income": income, "expenses": expenses})
    rows.append({"month": "2026-11", "income": 3550.0, "expenses": 2131.0})
    hist = pd.DataFrame(rows)
    prev = hist.copy()
    prev["month"] = prev["month"].str.replace("2026", "2025", regex=False)
    prev["income"] = (prev["income"] * 0.96).round()
    prev["expenses"] = (prev["expenses"] * 0.95).round()
    dec = pd.DataFrame([{"month": "2025-12", "income": 3408.0, "expenses": 2024.0}])
    prev = pd.concat([prev, dec], ignore_index=True)
    return hist, prev


def yoy_pct(current: float, previous: float) -> float | None:
    """Year-on-year change in percent: (this year - last year) / last year.

    YoY compares the SAME month a year apart, so seasonal spending
    (e.g. higher winter utility bills) cancels out. Returns None when
    last year's value is missing or zero (no base to compare against).
    """
    if previous is None or previous <= 0:
        return None
    return (current - previous) / previous * 100


def fetch_world_bank_cpi(timeout: int = 8) -> tuple[float | None, int | None]:
    """Latest annual US consumer-price inflation (World Bank API, no key).

    Indicator FP.CPI.TOTL.ZG, country US. Returns (value %, year) for
    the most recent non-null row, or (None, None) when offline or the
    response is unusable — the caller then falls back to the user's
    own YoY rate, and the script never crashes on a failed fetch.
    """
    import json
    import urllib.request

    url = (
        "https://api.worldbank.org/v2/country/US/indicator/FP.CPI.TOTL.ZG"
        "?format=json&per_page=5"
    )
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "budget-planner-ds/1.0"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        rows = data[1] if isinstance(data, list) and len(data) > 1 else []
        for row in rows:
            value = row.get("value")
            year = int(row.get("date")) if str(row.get("date")).isdigit() else None
            if isinstance(value, (int, float)) and year:
                # Keep full precision (like the app's pickCpi): rounding
                # to 2dp here would drift the forecast ~$0.12/year.
                return round(float(value), 4), year
    except Exception as exc:  # offline / timeout / bad response — fall back
        print(f"  (World Bank fetch failed: {exc}; using own YoY instead)")
    return None, None


def run_history_forecast() -> None:
    """Section 6: two-year history, YoY inflation, CPI, 12-month forecast."""
    hist, prev = build_demo_history()
    # Per-month YoY: match 2026 months to the same month in 2025.
    prev_by_mm = {m[5:]: (inc, exp) for m, inc, exp in
                  zip(prev["month"], prev["income"], prev["expenses"])}
    print("== 6. Two-year history + YoY inflation (DEMO data) ==")
    print("Current year 2026: detailed transactions per month.")
    print("Previous year 2025: TOTALS ONLY (no individual transactions kept).")
    yoy_list = []
    for _, r in hist.iterrows():
        p_inc, p_exp = prev_by_mm[r["month"][5:]]
        y = yoy_pct(r["expenses"], p_exp)
        yoy_list.append(y)
        print(f"  {r['month']}: income ${r['income']:,.0f}, expenses ${r['expenses']:,.2f}"
              f"  | Nov-style YoY expenses: {y:+.2f}% (vs 2025: ${p_exp:,.0f})")
    # Overall YoY over like-for-like months (Jan-Nov in both years).
    cur_exp = hist["expenses"].sum()
    prev_exp = sum(prev_by_mm[m[5:]][1] for m in hist["month"])
    overall_yoy = yoy_pct(cur_exp, prev_exp)
    print(f"Overall YoY expenses (Jan-Nov, like-for-like): {overall_yoy:+.2f}%")
    print()
    print("What YoY means: each month is compared with the SAME month a")
    print("year earlier, so normal seasonal ups and downs cancel out and")
    print("what is left is the real change in spending.")
    print()

    # Two inflation sources, combined the same way as the app.
    cpi, cpi_year = fetch_world_bank_cpi()
    if cpi is not None:
        print(f"Web CPI inflation (World Bank, {cpi_year}): {cpi:.2f}%")
        increment = cpi + (overall_yoy - cpi) * 0.5
        print("Why two sources: the web CPI says what prices in general are")
        print("doing; your own YoY says what YOUR spending is doing. The")
        print("forecast starts from CPI and moves halfway toward your trend:")
        print(f"  increment = CPI + (own YoY - CPI) x 0.5")
        print(f"            = {cpi:.2f} + ({overall_yoy:.2f} - {cpi:.2f}) x 0.5 = {increment:.2f}%")
    else:
        increment = overall_yoy
        print("Web CPI unavailable (offline) — falling back to your own YoY")
        print(f"  increment = own YoY = {increment:.2f}%")
    print()

    # 12-month forecast: recent 3-month average x (1 + increment).
    last3 = hist.tail(3)
    # Round the averages to cents first, exactly like the app's
    # recentAverage() — otherwise the forecast drifts by a cent.
    avg_inc = round(float(last3["income"].mean()), 2)
    avg_exp = round(float(last3["expenses"].mean()), 2)
    factor = 1 + increment / 100
    print(f"Recent 3-month average (Sep-Nov 2026): income ${avg_inc:,.2f}, "
          f"expenses ${avg_exp:,.2f}")
    print("Forecast = recent average x (1 + increment), same for all 12 months.")
    months = pd.period_range("2026-12", periods=12, freq="M")
    f_inc = round(avg_inc * factor, 2)
    f_exp = round(avg_exp * factor, 2)
    print("== 12-month forecast (simple model, NOT a guarantee) ==")
    print(f"  {'Month':<10}{'Income':>12}{'Expenses':>12}{'Net':>12}  vs same month last year (expenses)")
    total_inc = total_exp = 0.0
    for per in months:
        m = str(per)
        last = hist[hist["month"] == f"{int(m[:4]) - 1}{m[4:]}"]
        if last.empty:
            last = prev[prev["month"] == f"{int(m[:4]) - 1}{m[4:]}"]
        ly = yoy_pct(f_exp, float(last["expenses"].iloc[0])) if not last.empty else None
        total_inc += f_inc
        total_exp += f_exp
        print(f"  {m:<10}${f_inc:>11,.2f}${f_exp:>11,.2f}${f_inc - f_exp:>11,.2f}  "
              f"{ly:+.2f}%" if ly is not None else f"  {m:<10}${f_inc:>11,.2f}${f_exp:>11,.2f}${f_inc - f_exp:>11,.2f}  —")
    print(f"  Year-end totals: income ${total_inc:,.2f}, expenses ${total_exp:,.2f}, "
          f"net ${total_inc - total_exp:,.2f}")
    print()
    print("Limits of this forecast: it assumes the next 12 months look like")
    print("the last 3 months plus one inflation step. It cannot predict a")
    print("job change, a big one-off purchase, or inflation moving sharply.")
    print("It is a Semester-1 starter model for a portfolio, not a promise")
    print("about the future. With real data over several years, a proper")
    print("time-series model (seasonal / ARIMA) would replace it.")
    print("All figures above are DEMO data from the app's seed, not real spending.")

    # Chart: projected expenses vs same month last year.
    labels = [str(p) for p in months]
    last_year_exp = []
    for m in labels:
        ly = f"{int(m[:4]) - 1}{m[4:]}"
        row = hist[hist["month"] == ly]
        if row.empty:
            row = prev[prev["month"] == ly]
        last_year_exp.append(float(row["expenses"].iloc[0]) if not row.empty else 0)
    x = np.arange(len(labels))
    plt.figure(figsize=(10, 4))
    plt.bar(x - 0.2, last_year_exp, width=0.4, label="Same month last year")
    plt.bar(x + 0.2, [f_exp] * 12, width=0.4, label="Forecast")
    plt.xticks(x, labels, rotation=45)
    plt.ylabel("USD")
    plt.title("Projected monthly expenses vs same month last year (DEMO)")
    plt.legend()
    plt.tight_layout()
    plt.savefig(OUT / "forecast.png")
    plt.close()
    print("Chart saved: output/forecast.png")


if __name__ == "__main__":
    main()
