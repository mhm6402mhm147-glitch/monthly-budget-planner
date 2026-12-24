import type { Transaction } from '../types';

// Monthly analytics in minor units, ported formula-for-formula from the
// Python version (src/analytics.py) so both apps report identical numbers,
// including Python's round-half-to-even behaviour.

function todayLocal(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

export function monthShift(month: string, offset: number): string {
  const [year, number] = month.split('-').map(Number);
  const total = year * 12 + number - 1 + offset;
  const shiftedYear = Math.floor(total / 12);
  const zeroBased = total - shiftedYear * 12;
  return `${String(shiftedYear).padStart(4, '0')}-${String(zeroBased + 1).padStart(2, '0')}`;
}

export type Totals = [income: number, expenses: number, net: number];

export function totals(entries: readonly Transaction[]): Totals {
  const income = entries
    .filter((row) => row.type === 'Income')
    .reduce((sum, row) => sum + row.amount, 0);
  const expenses = entries
    .filter((row) => row.type === 'Expense')
    .reduce((sum, row) => sum + row.amount, 0);
  return [income, expenses, income - expenses];
}

export function categories(entries: readonly Transaction[]): Array<[string, number]> {
  const spent = new Map<string, number>();
  for (const row of entries) {
    if (row.type === 'Expense') {
      const key = row.category || 'Uncategorized';
      spent.set(key, (spent.get(key) ?? 0) + row.amount);
    }
  }
  return [...spent.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

function lastDayOf(month: string): number {
  const [year, number] = month.split('-').map(Number);
  return new Date(year, number, 0).getDate();
}

// Python round(): half-to-even.
export function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export interface Analytics {
  categories: Array<[string, number]>;
  burn: number | null;
  monthOverMonth: Totals | null;
  anomalies: Transaction[];
  forecast: Totals | null;
  forecastMonth: string;
}

export function analyze(
  entries: readonly Transaction[],
  month: string,
  today: string = todayLocal(),
): Analytics {
  const current = today.slice(0, 7);
  const groups = new Map<string, Transaction[]>();
  for (const row of entries) {
    const key = row.date.slice(0, 7);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  const selected = groups.get(month) ?? [];
  const [income, expenses, net] = totals(selected);
  const days = month < current ? lastDayOf(month) : month === current ? Number(today.slice(8, 10)) : 0;
  const elapsedExpense = totals(selected.filter((row) => row.date <= today))[1];
  const burn = days ? roundHalfEven(elapsedExpense / days) : null;

  const priorRows = groups.get(monthShift(month, -1));
  const prior = priorRows?.length ? totals(priorRows) : null;
  const monthOverMonth: Totals | null = prior
    ? [income - prior[0], expenses - prior[1], net - prior[2]]
    : null;

  const byCategory = new Map<string, Transaction[]>();
  for (const row of selected) {
    if (row.type !== 'Expense') continue;
    const group = byCategory.get(row.category);
    if (group) group.push(row);
    else byCategory.set(row.category, [row]);
  }
  const anomalies: Transaction[] = [];
  for (const rows of byCategory.values()) {
    for (const row of rows) {
      const peers = rows.filter((entry) => entry.id !== row.id).map((entry) => entry.amount);
      if (peers.length >= 2 && row.amount >= Math.max(5000, 2 * median(peers))) {
        anomalies.push(row);
      }
    }
  }

  // Up to three preceding completed months with entries; with no history,
  // fall back to the selected month as a preliminary baseline.
  const completed = [...groups.keys()]
    .filter((key) => key < current && key <= month && (groups.get(key)?.length ?? 0) > 0)
    .sort()
    .reverse()
    .slice(0, 3);
  const bases: Totals[] = completed.length
    ? completed.map((key) => totals(groups.get(key) ?? []))
    : selected.length
      ? [[income, expenses, net]]
      : [];
  let forecast: Totals | null = null;
  if (bases.length) {
    const forecastIncome = roundHalfEven(mean(bases.map((row) => row[0])));
    const forecastExpenses = roundHalfEven(mean(bases.map((row) => row[1])));
    forecast = [forecastIncome, forecastExpenses, forecastIncome - forecastExpenses];
  }

  return {
    categories: categories(selected),
    burn,
    monthOverMonth,
    anomalies,
    forecast,
    forecastMonth: monthShift(month, 1),
  };
}
