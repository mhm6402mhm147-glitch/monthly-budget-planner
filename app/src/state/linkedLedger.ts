import type { PlannerState, Transaction } from '../types';
import type { PresetRow } from './profileData';
import { dueDate } from '../utils/calculations';

const categories: Record<string, string> = {
  bills: 'Bills', subscriptions: 'Subscriptions', paychecks: 'Paycheck Planner',
  debts: 'Debt Payoff', goals: 'Savings Goals', assets: 'Net Worth',
};

export function updateLink(entries: Transaction[], source: string, record: string, details?: Omit<Transaction, 'id'|'linked'>, create = false) {
  const id = 'linked/' + source + '/' + record;
  const old = entries.find(row => row.id === id && row.linked?.source === source && row.linked.record === record);
  if (!details) return old ? entries.filter(row => row !== old) : entries;
  const row: Transaction = { ...details, id, linked: { source, record } };
  return old ? entries.map(item => item === old ? row : item) : create ? [...entries, row] : entries;
}

export function sectionDetails(state: PlannerState, source: string, row: { name: string; id: string }) {
  const category = categories[source];
  if (!category) return;
  const item = row as { id: string; name: string; amount?: number; day?: number; date?: string; month?: string; type?: string };
  const booked = state.transactions.find(tx => tx.linked?.source === source && tx.linked.record === item.id);
  const month = item.month ?? booked?.date.slice(0, 7) ?? state.month;
  return {
    name: item.name, category,
    date: item.date ?? (item.day ? dueDate(item.day, month) : month + '-01'),
    amount: item.amount ?? 0,
    type: source === 'paychecks' || (source === 'assets' && item.type === 'Asset') ? 'Income' as const : 'Expense' as const,
  };
}

export function presetDetails(section: string, row: PresetRow) {
  const category = section.split('/').at(-1) ?? section;
  return {
    name: row.title, date: row.date, amount: row.amount, category,
    type: /client invoice|sales invoice|income records|tax refund/i.test(category) ? 'Income' as const : 'Expense' as const,
  };
}

export function convertData(data: PlannerState, rate: number) {
  const money = (amount: number) => {
    const value = Math.round(amount * rate);
    if (!Number.isSafeInteger(value) || value > 100_000_000_000) throw new Error('The converted amount is outside the supported range.');
    return value;
  };
  const simple = <T extends { amount: number }>(rows: T[]) => rows.map(row => ({ ...row, amount: money(row.amount) }));
  const targets = (rows: PlannerState['goals']) => rows.map(row => ({ ...row, amount: money(row.amount), target: Math.max(1, money(row.target)) }));
  const next: PlannerState = {
    ...data, transactions: simple(data.transactions), budgets: simple(data.budgets), bills: simple(data.bills),
    subscriptions: simple(data.subscriptions), debts: targets(data.debts), goals: targets(data.goals),
    assets: simple(data.assets),
    challengeAmounts: Array.from({ length: 52 }, (_, i) => money(data.challengeAmounts?.[i] ?? (i + 1) * 100)),
    paychecks: data.paychecks.map(row => {
      const amount = Math.max(1, money(row.amount));
      const essentials = Math.min(amount, money(row.essentials));
      const savings = Math.min(amount - essentials, money(row.savings));
      const other = Math.min(amount - essentials - savings, money(row.other));
      return { ...row, amount, essentials, savings, other };
    }),
  };
  return { next, money };
}
