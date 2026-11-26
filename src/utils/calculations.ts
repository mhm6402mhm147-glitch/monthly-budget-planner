import type { AppState, Transaction } from '../types'
import { isValidDay, MAX_AMOUNT, safeMoney } from './validation'

/**
 * Integer USD-cents money handling (adapted from the ChatGPT build).
 * Amounts are stored in dollars in state, but every sum is done in
 * integer cents (Math.round(amount * 100)) and converted back, so
 * 0.1 + 0.2 style float errors can never creep into a total.
 * Non-finite / out-of-range amounts (corrupt storage) contribute 0
 * instead of poisoning a total with NaN or Infinity.
 */
export function toUsdCents(amountUsd: number): number {
  if (typeof amountUsd !== 'number' || !Number.isFinite(amountUsd)) return 0
  if (Math.abs(amountUsd) > MAX_AMOUNT) return 0
  return Math.round(amountUsd * 100)
}

export function fromUsdCents(cents: number): number {
  return cents / 100
}

function sumCents(transactions: Transaction[], type?: Transaction['type']): number {
  return transactions
    .filter((t) => !type || t.type === type)
    .reduce((sum, t) => sum + toUsdCents(t.amount), 0)
}

export function totalIncome(transactions: Transaction[]): number {
  return fromUsdCents(sumCents(transactions, 'Income'))
}

export function totalExpenses(transactions: Transaction[]): number {
  return fromUsdCents(sumCents(transactions, 'Expense'))
}

export function inMonth(transactions: Transaction[], month: string): Transaction[] {
  return transactions.filter((t) => (t.month ?? '2026-11') === month)
}

export function netAmount(transactions: Transaction[]): number {
  return totalIncome(transactions) - totalExpenses(transactions)
}

export function savingsRate(transactions: Transaction[]): number {
  const income = totalIncome(transactions)
  if (income === 0) return 0
  return (netAmount(transactions) / income) * 100
}

export function remainingBudget(state: AppState): number {
  return netAmount(state.transactions)
}

export function expensesByCategory(transactions: Transaction[]): { category: string; amount: number }[] {
  const map = new Map<string, number>()
  for (const t of transactions) {
    if (t.type !== 'Expense') continue
    map.set(t.category, (map.get(t.category) ?? 0) + toUsdCents(t.amount))
  }
  return [...map.entries()]
    .map(([category, cents]) => ({ category, amount: fromUsdCents(cents) }))
    .sort((a, b) => b.amount - a.amount)
}

export function subscriptionsMonthlyTotal(amounts: { amount: number; cycle: string }[]): number {
  return amounts.reduce(
    (sum, s) => sum + (s.cycle === 'Yearly' ? safeMoney(s.amount) / 12 : safeMoney(s.amount)),
    0,
  )
}

export function debtRemainingTotal(debts: { remaining: number }[]): number {
  return debts.reduce((sum, d) => sum + safeMoney(d.remaining), 0)
}

export function savingsTotal(goals: { saved: number; target: number }[]): {
  saved: number
  target: number
} {
  return {
    saved: goals.reduce((s, g) => s + safeMoney(g.saved), 0),
    target: goals.reduce((s, g) => s + safeMoney(g.target), 0),
  }
}

export function netWorthTotal(assets: { amount: number; kind: string }[]): number {
  return assets.reduce(
    (sum, a) => sum + (a.kind === 'Asset' ? safeMoney(a.amount) : -safeMoney(a.amount)),
    0,
  )
}

export function challengeTarget(weeks: { amount: number }[]): number {
  return weeks.reduce((s, w) => s + safeMoney(w.amount), 0)
}

export function challengeSaved(weeks: { amount: number; done: boolean }[]): number {
  return weeks.filter((w) => w.done).reduce((s, w) => s + safeMoney(w.amount), 0)
}

/** --- Analytics helpers (used by the Analytics tab) --- */

/** Expense total per day of month (1..daysInMonth), USD.
 *  Only real days count: "32", "00", "abc" and "" are ignored, so
 *  this and averageDailySpend can never disagree about elapsed days. */
export function expensesByDay(transactions: Transaction[], daysInMonth = 30): number[] {
  const days = Array.from({ length: daysInMonth }, () => 0)
  for (const t of transactions) {
    if (t.type !== 'Expense') continue
    if (!isValidDay(t.date, t.month ?? '2026-11')) continue
    const day = parseInt(t.date, 10)
    if (day >= 1 && day <= daysInMonth) days[day - 1] += t.amount
  }
  return days
}

/** Average daily expense, using the latest day that has a transaction.
 *  Only valid days (1-31) count as elapsed days. */
export function averageDailySpend(transactions: Transaction[]): { avg: number; elapsedDays: number } {
  const expenseDays = transactions
    .filter((t) => t.type === 'Expense')
    .map((t) => parseInt(t.date, 10))
    .filter((d) => Number.isFinite(d) && d >= 1 && d <= 31)
  const elapsedDays = expenseDays.length ? Math.max(...expenseDays) : 0
  const avg = elapsedDays > 0 ? totalExpenses(transactions) / elapsedDays : 0
  return { avg, elapsedDays }
}

/** Projected month-end spend: average daily spend × days in month. */
export function projectedMonthEnd(transactions: Transaction[], daysInMonth = 30): number {
  return averageDailySpend(transactions).avg * daysInMonth
}

/** Top expense category, or null when there are no expenses. */
export function topCategory(transactions: Transaction[]): { category: string; amount: number } | null {
  const byCat = expensesByCategory(transactions)
  return byCat.length ? byCat[0] : null
}
