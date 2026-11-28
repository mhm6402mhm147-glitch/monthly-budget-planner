import type { PlannerState, TransactionType } from '../types';
import { localDate } from '../utils/format';

function withIds<T extends object>(entries: T[]): Array<T & { id: string }> {
  return entries.map((entry, index) => ({ ...entry, id: String(index + 1) }));
}

export function demoData(month = localDate().slice(0, 7)): PlannerState {
  const date = (day: number) => month + '-' + String(day).padStart(2, '0');
  const budgetRows: [string, number][] = [
    ['Housing', 105000],
    ['Groceries', 40000],
    ['Utilities', 20000],
    ['Transport', 20000],
    ['Subscriptions', 32000],
    ['Personal', 12000],
  ];
  const transactionRows: [string, TransactionType, number, string, number][] = [
    ['Paycheck', 'Income', 320000, '', 1],
    ['Freelance work', 'Income', 35000, '', 12],
    ['Rent', 'Expense', 105000, 'Housing', 3],
    ['Grocery shops', 'Expense', 34550, 'Groceries', 8],
    ['Utility bills', 'Expense', 16223, 'Utilities', 10],
    ['Fuel and transit', 'Expense', 16000, 'Transport', 14],
    ['Monthly subscriptions', 'Expense', 31927, 'Subscriptions', 16],
    ['Personal spending', 'Expense', 9400, 'Personal', 18],
  ];
  const recurring = (entries: [string, number, number][]) =>
    withIds(entries.map(([name, amount, day]) => ({ name, amount, day })));
  const targets = (entries: [string, number, number][]) =>
    withIds(entries.map(([name, amount, target]) => ({ name, amount, target })));

  return {
    month,
    settings: { language: 'en', currency: 'USD', billLeadDays: 7 },
    paidBills: {},
    weeks: [],
    budgets: withIds(budgetRows.map(([name, amount]) => ({ name, amount, month }))),
    transactions: withIds(
      transactionRows.map(([name, type, amount, category, day]) => ({ name, type, amount, category, date: date(day) })),
    ),
    bills: recurring([
      ['Rent', 105000, 3],
      ['Internet', 6000, 10],
      ['Electricity', 10223, 16],
    ]),
    paychecks: withIds([
      { name: 'Paycheck', amount: 320000, date: date(1), essentials: 180000, savings: 60000, other: 20000 },
      { name: 'Freelance work', amount: 35000, date: date(12), essentials: 10000, savings: 15000, other: 5000 },
    ]),
    subscriptions: recurring([
      ['Streaming bundle', 2999, 4],
      ['Fitness membership', 6900, 7],
      ['Software suite', 5999, 12],
      ['Mobile plan', 7999, 16],
      ['Cloud storage', 999, 20],
      ['Meal membership', 7031, 25],
    ]),
    debts: targets([
      ['Auto loan', 950000, 1400000],
      ['Credit card', 400000, 520000],
    ]),
    goals: targets([
      ['Emergency fund', 200000, 500000],
      ['Vacation', 57000, 250000],
      ['Home upgrades', 20000, 150000],
    ]),
    assets: withIds([
      { name: 'Home equity value', amount: 5800000, type: 'Asset' as const },
      { name: 'Investments', amount: 997000, type: 'Asset' as const },
      { name: 'Cash and savings', amount: 390000, type: 'Asset' as const },
      { name: 'Other liabilities', amount: 0, type: 'Liability' as const },
    ]),
    meals: withIds([
      { name: 'Lemon chicken and rice', date: date(5), slot: 'Dinner' as const },
      { name: 'Black bean tacos', date: date(6), slot: 'Dinner' as const },
      { name: 'Roasted vegetable wraps', date: date(7), slot: 'Lunch' as const },
    ]),
    groceries: withIds([
      { name: 'Chicken breast', qty: 1, amount: 900, month, bought: false },
      { name: 'Brown rice', qty: 1, amount: 350, month, bought: false },
      { name: 'Bell peppers', qty: 3, amount: 150, month, bought: false },
    ]),
  };
}
