import type { AppState, MonthTotals } from '../types'
import { inMonth, totalExpenses, totalIncome } from './calculations'

export interface ForecastRow {
  month: string
  income: number
  expenses: number
  net: number
  /** Expense change vs the same month last year (%), null if unknown. */
  vsLastYearExpensesPct: number | null
  vsLastYearIncomePct: number | null
}

/** Monthly totals for every month present in the detailed transactions. */
export function detailedMonthlyTotals(
  transactions: AppState['transactions'],
): MonthTotals[] {
  const months = [...new Set(transactions.map((t) => t.month ?? '2026-11'))].sort()
  return months.map((month) => {
    const txs = inMonth(transactions, month)
    return { month, income: totalIncome(txs), expenses: totalExpenses(txs) }
  })
}

/** Year-on-year expense change for one month, in percent.
 *  YoY = (this year − last year) / last year × 100. Null when last
 *  year's value is missing or zero (no base to compare against). */
export function yoyExpenseForMonth(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null
  return ((current - previous) / previous) * 100
}

/**
 * Overall YoY expense change (%), comparing only the months present
 * in BOTH years, so a partial current year is not compared against a
 * full previous year. Null when no month overlaps.
 */
export function overallYoYExpense(current: MonthTotals[], previous: MonthTotals[]): number | null {
  const prevByMonth = new Map(previous.map((m) => [m.month.slice(5), m]))
  let cur = 0
  let prev = 0
  let overlap = 0
  for (const m of current) {
    const p = prevByMonth.get(m.month.slice(5))
    if (!p) continue
    cur += m.expenses
    prev += p.expenses
    overlap++
  }
  if (overlap === 0 || prev <= 0) return null
  return ((cur - prev) / prev) * 100
}

/**
 * The forecast's projected increment, in percent.
 *
 *   increment = CPI + (ownYoY − CPI) × 0.5
 *
 * The latest US consumer-price inflation from the web is the baseline
 * (what prices in general are doing). The user's own year-on-year
 * spending trend then pulls that baseline halfway toward their own
 * reality — if their spending is rising faster than CPI, the forecast
 * rises a bit faster too, and vice versa. When the web fetch is
 * unavailable (offline), the user's own YoY is used alone; when
 * neither exists, the increment is 0 (flat forecast).
 */
export function projectedIncrement(
  cpiPct: number | null,
  ownYoYPct: number | null,
): number {
  if (cpiPct === null) return ownYoYPct ?? 0
  if (ownYoYPct === null) return cpiPct
  return cpiPct + (ownYoYPct - cpiPct) * 0.5
}

/** Shift a YYYY-MM month by `delta` months (negative allowed). */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const total = y * 12 + (m - 1) + delta
  const year = Math.floor(total / 12)
  const mon = total - year * 12 + 1
  return `${year}-${String(mon).padStart(2, '0')}`
}

/**
 * Average monthly income/expenses over the last `n` months that have
 * detailed data, ending at `currentMonth`. Returns which months were
 * used, so the UI can say so honestly.
 */
export function recentAverage(
  transactions: AppState['transactions'],
  currentMonth: string,
  n = 3,
): { income: number; expenses: number; monthsUsed: string[] } {
  const totals = detailedMonthlyTotals(transactions)
    .filter((m) => m.month <= currentMonth)
    .sort((a, b) => (a.month < b.month ? 1 : -1))
    .slice(0, n)
  if (!totals.length) return { income: 0, expenses: 0, monthsUsed: [] }
  const income = totals.reduce((s, m) => s + m.income, 0) / totals.length
  const expenses = totals.reduce((s, m) => s + m.expenses, 0) / totals.length
  return {
    income: Math.round(income * 100) / 100,
    expenses: Math.round(expenses * 100) / 100,
    monthsUsed: totals.map((m) => m.month).sort(),
  }
}

/**
 * The 12 months after `state.month`, each projected as
 * recent-average × (1 + increment). The same-month-last-year
 * comparison comes from the detailed current-year months where
 * available, otherwise from the previous-year totals-only history.
 */
export function forecastNext12(state: AppState, incrementPct: number): ForecastRow[] {
  const avg = recentAverage(state.transactions, state.month, 3)
  const factor = 1 + incrementPct / 100
  const detailed = new Map(detailedMonthlyTotals(state.transactions).map((m) => [m.month, m]))
  const prevYear = new Map(state.previousYear.months.map((m) => [m.month, m]))
  const rows: ForecastRow[] = []
  for (let k = 1; k <= 12; k++) {
    const month = shiftMonth(state.month, k)
    const lastYearMonth = shiftMonth(month, -12)
    const lastYear = detailed.get(lastYearMonth) ?? prevYear.get(lastYearMonth)
    const income = Math.round(avg.income * factor * 100) / 100
    const expenses = Math.round(avg.expenses * factor * 100) / 100
    rows.push({
      month,
      income,
      expenses,
      net: Math.round((income - expenses) * 100) / 100,
      vsLastYearExpensesPct: lastYear ? yoyExpenseForMonth(expenses, lastYear.expenses) : null,
      vsLastYearIncomePct: lastYear
        ? yoyExpenseForMonth(income, lastYear.income)
        : null,
    })
  }
  return rows
}
