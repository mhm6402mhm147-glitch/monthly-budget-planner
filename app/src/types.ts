export type TransactionType = 'Income' | 'Expense'

export type PaymentMethod = 'Cash' | 'Card' | 'Bank Transfer'

export interface Transaction {
  id: string
  name: string
  type: TransactionType
  /** Amount stored in USD — the single base currency for the whole app. */
  amount: number
  category: string
  date: string // day of month, e.g. "03"; full date is `${month}-${date}`
  /** Budget month this transaction belongs to, e.g. "2026-11". */
  month?: string
  /** Currency the amount was entered in (USD for all demo rows). */
  currency: CurrencyCode
  /** Exchange rate (units of `currency` per 1 USD) at the time of entry. */
  exchange_rate: number
  payment_method: PaymentMethod
}

/** Demo comparison month for Analytics (clearly labelled demo in the UI). */
export interface PreviousMonthTotals {
  month: string
  income: number
  expenses: number
}

export const DEMO_PREVIOUS_MONTH: PreviousMonthTotals = {
  month: '2026-10',
  income: 3400,
  expenses: 1985,
}

export interface CategoryBudget {
  id: string
  name: string
  amount: number
}

export interface Bill {
  id: string
  name: string
  amount: number
  dueDay: number
  category: string
  paid: boolean
}

export interface Subscription {
  id: string
  name: string
  amount: number
  cycle: 'Monthly' | 'Yearly'
  category: string
}

export interface Debt {
  id: string
  name: string
  remaining: number
  target: number
  interestRate: number
}

export interface Goal {
  id: string
  name: string
  saved: number
  target: number
}

export interface Asset {
  id: string
  name: string
  amount: number
  kind: 'Asset' | 'Liability'
}

export interface Meal {
  id: string
  day: string
  slot: 'Breakfast' | 'Lunch' | 'Dinner'
  name: string
}

export interface GroceryItem {
  id: string
  name: string
  qty: number
  amount: number
  bought: boolean
}

export interface ChallengeWeek {
  week: number
  amount: number
  done: boolean
}

export type Language =
  | 'en'
  | 'fr'
  | 'es'
  | 'nl'
  | 'de'
  | 'it'
  | 'pt'
  | 'ar'
  | 'zh'
  | 'hi'
  | 'ur'

import type { CurrencyCode } from './data/currencies'

export interface Settings {
  language: Language
  billAlertDays: number
  currency: CurrencyCode
}

export interface AppState {
  month: string
  transactions: Transaction[]
  budgets: CategoryBudget[]
  bills: Bill[]
  subscriptions: Subscription[]
  debts: Debt[]
  goals: Goal[]
  assets: Asset[]
  meals: Meal[]
  groceries: GroceryItem[]
  challengeWeeks: ChallengeWeek[]
  settings: Settings
}
