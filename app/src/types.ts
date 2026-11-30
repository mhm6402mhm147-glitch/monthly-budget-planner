import type { Currency } from './utils/currency';
import type { Language } from './i18n/translations';

export interface Entry {
  id: string;
  name: string;
}
export interface MoneyEntry extends Entry {
  amount: number;
} // All currency values are integer USD cents.
export type TransactionType = 'Income' | 'Expense';
export interface Transaction extends MoneyEntry {
  paymentMethod?: string;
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
}
export interface Account extends MoneyEntry {
  type: 'Asset' | 'Liability';
}
export interface Meal extends Entry {
  date: string;
  slot: 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
}
export interface Grocery extends MoneyEntry {
  month: string;
  qty: number;
  bought: boolean;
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
  meals: Meal[];
  groceries: Grocery[];
}
export interface PlannerState extends Collections {
  customCategories?: string[];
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
  | 'food';
