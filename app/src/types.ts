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
  /** Id of the recurring rule that generated this row, if any.
   *  Generated rows get the deterministic id `rec-<ruleId>-<month>`,
   *  so generation can never create the same occurrence twice. */
  recurringRuleId?: string
}

/** A monthly recurring-transaction rule, created by the user in
 *  Transactions. Generation is monthly only: one occurrence per
 *  month, on `dayOfMonth` (clamped to the last day of short months),
 *  from `startMonth` until `endMonth` or `occurrences` is reached.
 *  Either limit may be omitted, meaning "no end". */
export interface RecurringRule {
  id: string
  name: string
  type: TransactionType
  /** Amount stored in USD — the single base currency for the whole app. */
  amount: number
  category: string
  /** Day of the month the occurrence lands on (1-31). */
  dayOfMonth: number
  /** First month to generate, e.g. "2026-11". */
  startMonth: string
  /** Last month to generate (inclusive), if the rule has an end date. */
  endMonth?: string
  /** Maximum number of monthly occurrences, if the rule has a count limit. */
  occurrences?: number
  currency: CurrencyCode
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
import type { ColorScheme } from './data/colorSchemes'
import type { FontChoice } from './data/fonts'

export interface Settings {
  language: Language
  billAlertDays: number
  currency: CurrencyCode
  colorScheme: ColorScheme
  /** 'system' = the phone's own font (system-ui stack); see data/fonts.ts. */
  font: FontChoice
}

/** Profile kinds: what the profile's books are for. */
export type ProfileKind = 'personal' | 'family' | 'organization' | 'custom'

/** One-tap starter presets offered when a profile is created. */
export type PresetId =
  | 'personal'
  | 'family'
  | 'organization'
  | 'wedding'
  | 'yearly-saving'
  | 'goal-saving'
  | 'blank'

/** One profile's books: everything in AppState except settings.
 *  Language / bill-alert window / colour scheme are global (app-level);
 *  currency is per profile (a family in PKR and a business in USD must
 *  not fight each other). */
export interface ProfileData {
  month: string
  transactions: Transaction[]
  recurringRules: RecurringRule[]
  previousYear: PreviousYear
  budgets: CategoryBudget[]
  bills: Bill[]
  subscriptions: Subscription[]
  debts: Debt[]
  goals: Goal[]
  assets: Asset[]
  meals: Meal[]
  groceries: GroceryItem[]
  challengeWeeks: ChallengeWeek[]
}

export interface Profile {
  id: string
  name: string
  kind: ProfileKind
  /** Which preset seeded this profile ('personal' for the migrated
   *  default profile). Used by Reset to re-seed the right structure. */
  preset: PresetId
  currency: CurrencyCode
  createdAt: string // ISO date
  data: ProfileData
}

/** App-level settings: shared by every profile. */
export interface GlobalSettings {
  language: Language
  billAlertDays: number
  colorScheme: ColorScheme
  font: FontChoice
}

/** The whole multi-profile store: all profiles, which one is active,
 *  and the shared settings. Persisted under PROFILES_KEY. */
export interface ProfilesModel {
  profiles: Profile[]
  activeProfileId: string
  settings: GlobalSettings
}

/** One month of totals-only history (previous year): no individual
 *  transactions are kept for last year, just the two totals. */
export interface MonthTotals {
  month: string // YYYY-MM
  income: number
  expenses: number
}

/** Previous-year history: 12 months of totals only. */
export interface PreviousYear {
  year: number
  months: MonthTotals[]
}

export interface AppState {
  month: string
  transactions: Transaction[]
  /** User-created monthly recurring rules (empty for the demo seed). */
  recurringRules: RecurringRule[]
  /** Previous-year totals-only history (12 months). */
  previousYear: PreviousYear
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
