import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import type {
  AppState, Bill, Debt, Goal, GroceryItem, Language, Subscription, Transaction,
} from '../types'
import type { CurrencyCode } from '../data/currencies'
import { demoData } from '../data/demoData'

export const STORAGE_KEY = 'monthly-budget-planner-v1'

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
      return { ...state, settings: { ...state.settings, language: action.language } }
    case 'SET_BILL_ALERT_DAYS':
      return { ...state, settings: { ...state.settings, billAlertDays: action.days } }
    case 'SET_CURRENCY':
      return { ...state, settings: { ...state.settings, currency: action.currency } }
    case 'SET_MONTH':
      // Only YYYY-MM values are accepted; the demo month is 2026-11.
      if (!/^\d{4}-\d{2}$/.test(action.month)) return state
      return { ...state, month: action.month }
    case 'RESET_DEMO':
      // Restore the demo month but keep the user's language/currency.
      return { ...demoData(), settings: state.settings }
    case 'CLEAR_ALL':
      return { ...demoData(), transactions: [], bills: [], subscriptions: [], settings: state.settings }
    default:
      return state
  }
}

function loadInitial(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return demoData()
    const parsed = JSON.parse(raw) as AppState
    if (!parsed || !Array.isArray(parsed.transactions)) return demoData()
    // Migrate older saved state that predates the currency setting and the
    // clean transaction schema (currency / exchange_rate / payment_method).
    const transactions = parsed.transactions.map((tx) => ({
      ...tx,
      month: tx.month ?? parsed.month ?? '2026-11',
      currency: tx.currency ?? 'USD',
      exchange_rate: tx.exchange_rate ?? 1,
      payment_method: tx.payment_method ?? 'Cash',
    }))
    return {
      ...parsed,
      transactions,
      month: parsed.month ?? '2026-11',
      settings: {
        language: parsed.settings?.language ?? 'en',
        billAlertDays: parsed.settings?.billAlertDays ?? 7,
        currency: parsed.settings?.currency ?? 'USD',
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
