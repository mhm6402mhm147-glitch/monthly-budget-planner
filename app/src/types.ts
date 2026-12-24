import type { Currency } from './utils/currency';
import type { Language } from './i18n/translations';

export interface Entry {
  id: string;
  name: string;
}
export interface MoneyEntry extends Entry {
  amount: number;
} // Monetary values use integer hundredths of the profile currency.
export type TransactionType = 'Income' | 'Expense';
export interface Transaction extends MoneyEntry {
  paymentMethod?: string;
  linked?: { source: string; record: string };
  type: TransactionType;
  category: string;
  date: string;
}
export interface CategoryBudget extends MoneyEntry {
  month: string;
}
export interface RecurringCharge extends MoneyEntry {
  day: number;
}
export interface Paycheck extends MoneyEntry {
  date: string;
  essentials: number;
  savings: number;
  other: number;
}
export interface TargetBalance extends MoneyEntry {
  target: number;
  deadline?: string;
}
export interface Account extends MoneyEntry {
  type: 'Asset' | 'Liability';
}
export interface Collections {
  transactions: Transaction[];
  budgets: CategoryBudget[];
  bills: RecurringCharge[];
  paychecks: Paycheck[];
  subscriptions: RecurringCharge[];
  debts: TargetBalance[];
  goals: TargetBalance[];
  assets: Account[];
}
export interface PlannerState extends Collections {
  customCategories?: string[];
  challengeAmounts?: number[];
  month: string;
  settings: { language: Language; currency: Currency; billLeadDays: number };
  paidBills: Record<string, boolean>;
  weeks: number[];
}
export type Collection = keyof Collections;
export type RecordOf<K extends Collection> = Collections[K][number];
export type Page =
  | 'dashboard'
  | 'transactions'
  | 'settings'
  | 'budgets'
  | 'bills'
  | 'paychecks'
  | 'subscriptions'
  | 'debts'
  | 'goals'
  | 'assets'
  | 'analytics';
