import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import type {
  AppState, Bill, Debt, Goal, GroceryItem, Language, Subscription, Transaction,
} from '../types'
import { isSupportedCurrency, type CurrencyCode } from '../data/currencies'
import { LANGS } from '../i18n/translations'
import { demoData } from '../data/demoData'
import {
  isValidMonth, sanitizeAmount, sanitizeDay, safeInt, safeMoney, safeNumber,
  safeString,
} from '../utils/validation'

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
    id: safeString(raw.id) || `tx-${Math.random().toString(36).slice(2, 10)}`,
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
  switch (action.type) {
    case 'ADD_TRANSACTION':
      return { ...state, transactions: [...state.transactions, action.tx] }
    case 'UPDATE_TRANSACTION':
      return {
        ...state,
        transactions: state.transactions.map((t) => (t.id === action.tx.id ? action.tx : t)),
      }
    case 'DELETE_TRANSACTION':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== action.id) }
    case 'TOGGLE_BILL_PAID':
      return {
        ...state,
        bills: state.bills.map((b) => (b.id === action.id ? { ...b, paid: !b.paid } : b)),
      }
    case 'ADD_BILL':
      return { ...state, bills: [...state.bills, action.bill] }
    case 'DELETE_BILL':
      return { ...state, bills: state.bills.filter((b) => b.id !== action.id) }
    case 'ADD_SUBSCRIPTION':
      return { ...state, subscriptions: [...state.subscriptions, action.sub] }
    case 'DELETE_SUBSCRIPTION':
      return { ...state, subscriptions: state.subscriptions.filter((s) => s.id !== action.id) }
    case 'UPDATE_DEBT':
      return {
        ...state,
        debts: state.debts.map((d) => (d.id === action.debt.id ? action.debt : d)),
      }
    case 'UPDATE_GOAL':
      return {
        ...state,
        goals: state.goals.map((g) => (g.id === action.goal.id ? action.goal : g)),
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
    case 'ADD_GROCERY':
      return { ...state, groceries: [...state.groceries, action.item] }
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
        id: safeString(b.id), name: safeString(b.name), amount: safeMoney(b.amount),
      })),
      bills: validList(parsed.bills, demo.bills).map((b: any) => ({
        id: safeString(b.id), name: safeString(b.name), amount: safeMoney(b.amount),
        dueDay: safeInt(b.dueDay, 1, 31, 1), category: safeString(b.category),
        paid: b.paid === true,
      })),
      subscriptions: validList(parsed.subscriptions, demo.subscriptions).map((s: any) => ({
        id: safeString(s.id), name: safeString(s.name), amount: safeMoney(s.amount),
        cycle: s.cycle === 'Yearly' ? 'Yearly' : 'Monthly',
        category: safeString(s.category),
      })),
      debts: validList(parsed.debts, demo.debts).map((d: any) => ({
        id: safeString(d.id), name: safeString(d.name),
        remaining: safeMoney(d.remaining), target: safeMoney(d.target),
        interestRate: safeNumber(d.interestRate),
      })),
      goals: validList(parsed.goals, demo.goals).map((g: any) => ({
        id: safeString(g.id), name: safeString(g.name),
        saved: safeMoney(g.saved), target: safeMoney(g.target),
      })),
      assets: validList(parsed.assets, demo.assets).map((a: any) => ({
        id: safeString(a.id), name: safeString(a.name), amount: safeMoney(a.amount),
        kind: a.kind === 'Liability' ? 'Liability' : 'Asset',
      })),
      meals: validList(parsed.meals, demo.meals).map((m: any) => ({
        id: safeString(m.id), day: safeString(m.day),
        slot: ['Breakfast', 'Lunch', 'Dinner'].includes(m.slot) ? m.slot : 'Dinner',
        name: safeString(m.name),
      })),
      groceries: validList(parsed.groceries, demo.groceries).map((g: any) => ({
        id: safeString(g.id), name: safeString(g.name),
        qty: Math.max(1, safeInt(g.qty, 1, 9999, 1)), amount: safeMoney(g.amount),
        bought: g.bought === true,
      })),
      challengeWeeks: validList(parsed.challengeWeeks, demo.challengeWeeks).map((w: any) => ({
        week: safeInt(w.week, 1, 52, 1), amount: safeMoney(w.amount), done: w.done === true,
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
