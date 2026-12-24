import type { Paycheck, PlannerState, RecurringCharge, Transaction } from '../types';
import { localDate } from './format';

export const sumBy = <T>(rows: readonly T[], value: (entry: T) => number) =>
  rows.reduce((total, entry) => total + value(entry), 0);
export const totalAmount = (rows: readonly { amount: number }[]) => sumBy(rows, (row) => row.amount);
export const inMonth = <T extends { date: string }>(rows: readonly T[], month: string) =>
  rows.filter((item) => item.date.slice(0, 7) === month);
export const progress = (amount: number, target: number) => (target ? amount / target : 0);
export const categoryOf = (entry: Transaction) =>
  entry.category || (entry.type === 'Income' ? 'Income' : 'Uncategorized');

export function monthly(state: PlannerState) {
  const entries = inMonth(state.transactions, state.month).sort((a, b) => b.date.localeCompare(a.date));
  const income = totalAmount(entries.filter((entry) => entry.type === 'Income'));
  const expenses = totalAmount(entries.filter((entry) => entry.type === 'Expense'));
  const net = income - expenses;
  return { entries, income, expenses, net, savingsRate: income ? net / income : null };
}

export function categoryBudgets(state: PlannerState, entries = monthly(state).entries) {
  const categories = new Map(
    state.budgets
      .filter((entry) => entry.month === state.month)
      .map((entry) => [entry.name, { name: entry.name, budget: entry, actual: 0 }]),
  );
  const unplanned = new Map<string, number>();
  for (const entry of entries) {
    if (entry.type !== 'Expense') continue;
    const name = categoryOf(entry);
    const category = categories.get(name);
    if (category) category.actual += entry.amount;
    else unplanned.set(name, (unplanned.get(name) ?? 0) + entry.amount);
  }
  return [
    ...categories.values(),
    ...Array.from(unplanned, ([name, actual]) => ({ name, actual, budget: undefined })),
  ].sort((a, b) => b.actual - a.actual || a.name.localeCompare(b.name));
}

export function worth(state: PlannerState) {
  const assets = totalAmount(state.assets.filter((entry) => entry.type === 'Asset'));
  const liabilities =
    totalAmount(state.assets.filter((entry) => entry.type === 'Liability')) + totalAmount(state.debts);
  return { assets, liabilities, netWorth: assets - liabilities };
}

export const allocated = (entry: Paycheck) => entry.essentials + entry.savings + entry.other;
export const challengeWeeks = Array.from({ length: 52 }, (_, index) => index + 1);
export const weekAmount = (week: number, data: PlannerState) => data.challengeAmounts?.[week - 1] ?? week * 100;
export const billKey = (id: string, month: string) => month + '/' + id;
export const billPaid = (state: PlannerState, id: string, month = state.month) => !!state.paidBills[billKey(id, month)];

export function dueDate(day: number, month: string) {
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return month + '-' + String(Math.min(day, lastDay)).padStart(2, '0');
}

export function daysBetween(today: string, due: string) {
  return (Date.parse(due + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86_400_000;
}

export function billAlerts(state: PlannerState, today = localDate()) {
  const current = today.slice(0, 7);
  const [year, month] = current.split('-').map(Number);
  const next = localDate(new Date(year, month, 1)).slice(0, 7);
  return [current, next]
    .flatMap((month) =>
      state.bills.flatMap((bill: RecurringCharge) => {
        if (billPaid(state, bill.id, month)) return [];
        const due = dueDate(bill.day, month);
        const days = daysBetween(today, due);
        return days <= state.settings.billLeadDays ? [{ bill, due, days }] : [];
      }),
    )
    .sort((a, b) => a.days - b.days);
}

// Exact remaining-months math: the amount to set aside in each of the
// months remaining until the target month. A target two calendar months
// out spreads over 2 months (800 remaining -> 400/month, not 267). A
// target in the current month, or already past, is due in full now.
export function monthsUntil(deadline: string, month: string) {
  const [y, m] = month.split('-').map(Number);
  const [endYear, endMonth] = deadline.split('-').map(Number);
  return (endYear - y) * 12 + endMonth - m;
}
export function monthlyTarget(remaining: number, deadline: string | undefined, month: string) {
  if (!deadline) return 0;
  return Math.ceil(Math.max(0, remaining) / Math.max(1, monthsUntil(deadline, month)));
}

export function plannedTargets(state: PlannerState) {
  const savings = sumBy(state.goals, goal => monthlyTarget(goal.target - goal.amount, goal.deadline, state.month));
  const debt = sumBy(state.debts, loan => monthlyTarget(loan.amount, loan.deadline, state.month));
  const net = monthly(state).net;
  return { savings, debt, net, available: net - savings - debt };
}
