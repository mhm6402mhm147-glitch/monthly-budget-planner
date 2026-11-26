import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import type {
  AppState, Bill, Debt, Goal, GroceryItem, Language, Subscription, Transaction,
} from '../types'
import { isSupportedCurrency, type CurrencyCode } from '../data/currencies'
import { LANGS } from '../i18n/translations'
import { demoData } from '../data/demoData'
import {
  isValidMonth, sanitizeAmount, sanitizeDay, safeInt, safeNonNegative, safeNumber,
  safeString,
} from '../utils/validation'
import { uid } from '../utils/format'

export const STORAGE_KEY = 'monthly-budget-planner-v1'

const LANGUAGE_CODES = new Set(LANGS.map((l) => l.code))
const PAYMENT_METHODS = new Set(['Cash', 'Card', 'Bank Transfer'])

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** A list from storage is only trusted if it is an array of objects. */
function validList<T>(value: unknown, fallback: T[]): T[] {
  if (!Array.isArray(value)) return fallback
  return value.filter(isObject) as T[]
}

/** Sanitise one stored transaction; returns null when it must be dropped
 *  (bad id/type/amount/date — a corrupt row can never poison a total). */
function sanitizeTransaction(raw: unknown, month: string): Transaction | null {
  if (!isObject(raw)) return null
  const amount = sanitizeAmount(raw.amount)
  if (amount === null) return null
  const txMonth = isValidMonth(raw.month) ? (raw.month as string) : month
  const day = sanitizeDay(raw.date, txMonth)
  if (day === null) return null
  const currency = isSupportedCurrency(raw.currency) ? raw.currency : 'USD'
  const rate = typeof raw.exchange_rate === 'number' && Number.isFinite(raw.exchange_rate) && raw.exchange_rate > 0
    ? raw.exchange_rate
    : 1
  return {
    id: safeString(raw.id) || uid(),
    name: safeString(raw.name),
    type: raw.type === 'Income' ? 'Income' : 'Expense',
    amount,
    category: safeString(raw.category),
    date: day,
    month: txMonth,
    currency,
    exchange_rate: rate,
    payment_method: PAYMENT_METHODS.has(safeString(raw.payment_method))
      ? (raw.payment_method as Transaction['payment_method'])
      : 'Cash',
  }
}

/** Sanitise one bill; null when it must be dropped (bad amount). */
function sanitizeBill(raw: unknown): Bill | null {
  if (!isObject(raw)) return null
  const amount = safeNonNegative(raw.amount)
  if (amount <= 0) return null
  return {
    id: safeString(raw.id) || uid(),
    name: safeString(raw.name),
    amount,
    dueDay: safeInt(raw.dueDay, 1, 31, 1),
    category: safeString(raw.category),
    paid: raw.paid === true,
  }
}

/** Sanitise one subscription; null when it must be dropped. */
function sanitizeSubscription(raw: unknown): Subscription | null {
  if (!isObject(raw)) return null
  const amount = safeNonNegative(raw.amount)
  if (amount <= 0) return null
  return {
    id: safeString(raw.id) || uid(),
    name: safeString(raw.name),
    amount,
    cycle: raw.cycle === 'Yearly' ? 'Yearly' : 'Monthly',
    category: safeString(raw.category),
  }
}

/** Sanitise one debt; null when it has no usable id. */
function sanitizeDebt(raw: unknown): Debt | null {
  if (!isObject(raw)) return null
  const id = safeString(raw.id)
  if (!id) return null
  return {
    id,
    name: safeString(raw.name),
    remaining: safeNonNegative(raw.remaining),
    target: safeNonNegative(raw.target),
    interestRate: Math.min(100, Math.max(0, safeNumber(raw.interestRate))),
  }
}

/** Sanitise one savings goal; null when it has no usable id. */
function sanitizeGoal(raw: unknown): Goal | null {
  if (!isObject(raw)) return null
  const id = safeString(raw.id)
  if (!id) return null
  return {
    id,
    name: safeString(raw.name),
    saved: safeNonNegative(raw.saved),
    target: safeNonNegative(raw.target),
  }
}

/** Sanitise one grocery item; null when it must be dropped. */
function sanitizeGrocery(raw: unknown): GroceryItem | null {
  if (!isObject(raw)) return null
  return {
    id: safeString(raw.id) || uid(),
    name: safeString(raw.name),
    qty: safeInt(raw.qty, 1, 9999, 1),
    amount: safeNonNegative(raw.amount),
    bought: raw.bought === true,
  }
}

type Action =
  | { type: 'ADD_TRANSACTION'; tx: Transaction }
  | { type: 'UPDATE_TRANSACTION'; tx: Transaction }
  | { type: 'DELETE_TRANSACTION'; id: string }
  | { type: 'TOGGLE_BILL_PAID'; id: string }
  | { type: 'ADD_BILL'; bill: Bill }
  | { type: 'DELETE_BILL'; id: string }
  | { type: 'ADD_SUBSCRIPTION'; sub: Subscription }
  | { type: 'DELETE_SUBSCRIPTION'; id: string }
  | { type: 'UPDATE_DEBT'; debt: Debt }
  | { type: 'UPDATE_GOAL'; goal: Goal }
  | { type: 'TOGGLE_CHALLENGE_WEEK'; week: number }
  | { type: 'TOGGLE_GROCERY'; id: string }
  | { type: 'ADD_GROCERY'; item: GroceryItem }
  | { type: 'SET_LANGUAGE'; language: Language }
  | { type: 'SET_BILL_ALERT_DAYS'; days: number }
  | { type: 'SET_CURRENCY'; currency: CurrencyCode }
  | { type: 'SET_MONTH'; month: string }
  | { type: 'RESET_DEMO' }
  | { type: 'CLEAR_ALL' }

function reducer(state: AppState, action: Action): AppState {
  // Every add/update payload is sanitised here, not just stored state:
  // the reducer used to accept any dispatch payload verbatim, so one
  // hostile action (NaN amount, object for a name, duplicate id) could
  // poison totals and crash renders ("Objects are not valid as a React
  // child"). Invalid payloads are dropped; the state is unchanged.
  switch (action.type) {
    case 'ADD_TRANSACTION': {
      const tx = sanitizeTransaction(action.tx, state.month)
      if (!tx) return state
      // Duplicate ids break React keys and make UPDATE/DELETE hit
      // several rows at once — give a fresh id instead.
      if (state.transactions.some((t) => t.id === tx.id)) tx.id = uid()
      return { ...state, transactions: [...state.transactions, tx] }
    }
    case 'UPDATE_TRANSACTION': {
      const tx = sanitizeTransaction(action.tx, state.month)
      if (!tx) return state
      return {
        ...state,
        transactions: state.transactions.map((t) => (t.id === tx.id ? tx : t)),
      }
    }
    case 'DELETE_TRANSACTION':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== action.id) }
    case 'TOGGLE_BILL_PAID':
      return {
        ...state,
        bills: state.bills.map((b) => (b.id === action.id ? { ...b, paid: !b.paid } : b)),
      }
    case 'ADD_BILL': {
      const bill = sanitizeBill(action.bill)
      if (!bill) return state
      if (state.bills.some((b) => b.id === bill.id)) bill.id = uid()
      return { ...state, bills: [...state.bills, bill] }
    }
    case 'DELETE_BILL':
      return { ...state, bills: state.bills.filter((b) => b.id !== action.id) }
    case 'ADD_SUBSCRIPTION': {
      const sub = sanitizeSubscription(action.sub)
      if (!sub) return state
      if (state.subscriptions.some((s) => s.id === sub.id)) sub.id = uid()
      return { ...state, subscriptions: [...state.subscriptions, sub] }
    }
    case 'DELETE_SUBSCRIPTION':
      return { ...state, subscriptions: state.subscriptions.filter((s) => s.id !== action.id) }
    case 'UPDATE_DEBT': {
      const debt = sanitizeDebt(action.debt)
      if (!debt) return state
      return {
        ...state,
        debts: state.debts.map((d) => (d.id === debt.id ? debt : d)),
      }
    }
    case 'UPDATE_GOAL': {
      const goal = sanitizeGoal(action.goal)
      if (!goal) return state
      return {
        ...state,
        goals: state.goals.map((g) => (g.id === goal.id ? goal : g)),
      }
    }
    case 'TOGGLE_CHALLENGE_WEEK':
      return {
        ...state,
        challengeWeeks: state.challengeWeeks.map((w) =>
          w.week === action.week ? { ...w, done: !w.done } : w,
        ),
      }
    case 'TOGGLE_GROCERY':
      return {
        ...state,
        groceries: state.groceries.map((g) =>
          g.id === action.id ? { ...g, bought: !g.bought } : g,
        ),
      }
    case 'ADD_GROCERY': {
      const item = sanitizeGrocery(action.item)
      if (!item) return state
      if (state.groceries.some((g) => g.id === item.id)) item.id = uid()
      return { ...state, groceries: [...state.groceries, item] }
    }
    case 'SET_LANGUAGE':
      return LANGUAGE_CODES.has(action.language)
        ? { ...state, settings: { ...state.settings, language: action.language } }
        : state
    case 'SET_BILL_ALERT_DAYS':
      return Number.isFinite(action.days)
        ? { ...state, settings: { ...state.settings, billAlertDays: safeInt(action.days, 1, 30, 7) } }
        : state
    case 'SET_CURRENCY':
      return isSupportedCurrency(action.currency)
        ? { ...state, settings: { ...state.settings, currency: action.currency } }
        : state
    case 'SET_MONTH':
      // Only real YYYY-MM values are accepted; the demo month is 2026-11.
      if (!isValidMonth(action.month)) return state
      return { ...state, month: action.month }
    case 'RESET_DEMO':
      // Restore the demo month but keep the user's language/currency.
      return { ...demoData(), settings: state.settings }
    case 'CLEAR_ALL':
      // Clear EVERYTHING — budgets, debts, goals, assets, meals,
      // groceries and the challenge included, not just transactions.
      return {
        ...demoData(),
        transactions: [],
        budgets: [],
        bills: [],
        subscriptions: [],
        debts: [],
        goals: [],
        assets: [],
        meals: [],
        groceries: [],
        challengeWeeks: [],
        settings: state.settings,
      }
    default:
      return state
  }
}

function loadInitial(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return demoData()
    const parsed: unknown = JSON.parse(raw)
    // Wrong top-level shape (string / array / number) -> demo data.
    if (!isObject(parsed)) return demoData()
    const demo = demoData()
    const month = isValidMonth(parsed.month) ? (parsed.month as string) : '2026-11'
    const settingsRaw = isObject(parsed.settings) ? parsed.settings : {}
    // Migrate older saved state that predates the currency setting and the
    // clean transaction schema (currency / exchange_rate / payment_method).
    // Corrupt rows are dropped, never kept verbatim.
    const transactions = validList(parsed.transactions, demo.transactions)
      .map((tx) => sanitizeTransaction(tx, month))
      .filter((tx): tx is Transaction => tx !== null)
    return {
      month,
      transactions,
      budgets: validList(parsed.budgets, demo.budgets).map((b: any) => ({
        id: safeString(b.id), name: safeString(b.name), amount: safeNonNegative(b.amount),
      })),
      bills: validList(parsed.bills, demo.bills).map((b: any) => ({
        id: safeString(b.id), name: safeString(b.name), amount: safeNonNegative(b.amount),
        dueDay: safeInt(b.dueDay, 1, 31, 1), category: safeString(b.category),
        paid: b.paid === true,
      })),
      subscriptions: validList(parsed.subscriptions, demo.subscriptions).map((s: any) => ({
        id: safeString(s.id), name: safeString(s.name), amount: safeNonNegative(s.amount),
        cycle: s.cycle === 'Yearly' ? 'Yearly' : 'Monthly',
        category: safeString(s.category),
      })),
      debts: validList(parsed.debts, demo.debts).map((d: any) => ({
        id: safeString(d.id), name: safeString(d.name),
        remaining: safeNonNegative(d.remaining), target: safeNonNegative(d.target),
        interestRate: Math.min(100, Math.max(0, safeNumber(d.interestRate))),
      })),
      goals: validList(parsed.goals, demo.goals).map((g: any) => ({
        id: safeString(g.id), name: safeString(g.name),
        saved: safeNonNegative(g.saved), target: safeNonNegative(g.target),
      })),
      assets: validList(parsed.assets, demo.assets).map((a: any) => ({
        id: safeString(a.id), name: safeString(a.name), amount: safeNonNegative(a.amount),
        kind: a.kind === 'Liability' ? 'Liability' : 'Asset',
      })),
      meals: validList(parsed.meals, demo.meals).map((m: any) => ({
        id: safeString(m.id), day: safeString(m.day),
        slot: ['Breakfast', 'Lunch', 'Dinner'].includes(m.slot) ? m.slot : 'Dinner',
        name: safeString(m.name),
      })),
      groceries: validList(parsed.groceries, demo.groceries).map((g: any) => ({
        id: safeString(g.id), name: safeString(g.name),
        qty: Math.max(1, safeInt(g.qty, 1, 9999, 1)), amount: safeNonNegative(g.amount),
        bought: g.bought === true,
      })),
      challengeWeeks: validList(parsed.challengeWeeks, demo.challengeWeeks).map((w: any) => ({
        week: safeInt(w.week, 1, 52, 1), amount: safeNonNegative(w.amount), done: w.done === true,
      })),
      settings: {
        language: LANGUAGE_CODES.has(settingsRaw.language as Language)
          ? (settingsRaw.language as Language)
          : 'en',
        billAlertDays: safeInt(settingsRaw.billAlertDays, 1, 30, 7),
        currency: isSupportedCurrency(settingsRaw.currency) ? settingsRaw.currency : 'USD',
      },
    }
  } catch {
    return demoData()
  }
}

interface StoreValue {
  state: AppState
  dispatch: React.Dispatch<Action>
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadInitial)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // storage full or unavailable — app keeps working in memory
    }
  }, [state])

  const value = useMemo(() => ({ state, dispatch }), [state])
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}
