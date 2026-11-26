import type { AppState, Transaction } from '../types'

export function totalIncome(transactions: Transaction[]): number {
  return transactions
    .filter((t) => t.type === 'Income')
    .reduce((sum, t) => sum + t.amount, 0)
}

export function totalExpenses(transactions: Transaction[]): number {
  return transactions
    .filter((t) => t.type === 'Expense')
    .reduce((sum, t) => sum + t.amount, 0)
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
    map.set(t.category, (map.get(t.category) ?? 0) + t.amount)
  }
  return [...map.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
}

export function subscriptionsMonthlyTotal(amounts: { amount: number; cycle: string }[]): number {
  return amounts.reduce(
    (sum, s) => sum + (s.cycle === 'Yearly' ? s.amount / 12 : s.amount),
    0,
  )
}

export function debtRemainingTotal(debts: { remaining: number }[]): number {
  return debts.reduce((sum, d) => sum + d.remaining, 0)
}

export function savingsTotal(goals: { saved: number; target: number }[]): {
  saved: number
  target: number
} {
  return {
    saved: goals.reduce((s, g) => s + g.saved, 0),
    target: goals.reduce((s, g) => s + g.target, 0),
  }
}

export function netWorthTotal(assets: { amount: number; kind: string }[]): number {
  return assets.reduce(
    (sum, a) => sum + (a.kind === 'Asset' ? a.amount : -a.amount),
    0,
  )
}

export function challengeTarget(weeks: { amount: number }[]): number {
  return weeks.reduce((s, w) => s + w.amount, 0)
}

export function challengeSaved(weeks: { amount: number; done: boolean }[]): number {
  return weeks.filter((w) => w.done).reduce((s, w) => s + w.amount, 0)
}
