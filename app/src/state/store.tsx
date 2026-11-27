import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import type {
  AppState, Bill, Debt, Goal, GroceryItem, Language, PresetId, ProfileKind, ProfilesModel,
  RecurringRule, Subscription, Transaction,
} from '../types'
import { isSupportedCurrency, type CurrencyCode } from '../data/currencies'
import { isColorScheme, type ColorScheme } from '../data/colorSchemes'
import { isFont, type FontChoice } from '../data/fonts'
import { LANGS } from '../i18n/translations'
import { demoData } from '../data/demoData'
import { dueOccurrences, sanitizeRecurringRule } from '../utils/recurring'
import {
  isValidMonth, sanitizeAmount, sanitizeDay, safeInt, safeNonNegative, safeNumber,
  safeString,
} from '../utils/validation'
import { uid } from '../utils/format'
import {
  PROFILES_KEY, appStateFromModel, applyAppStateToModel, createProfile,
  demoModel, modelFromAppState, profileDataFromState, sanitizeModel,
} from './profiles'
import { isPresetId, presetKind, seedPreset } from '../data/presets'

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
  | { type: 'RESTORE_TRANSACTION'; tx: Transaction; index: number }
  | { type: 'ADD_RECURRING_RULE'; rule: RecurringRule }
  | { type: 'UPDATE_RECURRING_RULE'; rule: RecurringRule }
  | { type: 'DELETE_RECURRING_RULE'; id: string }
  | { type: 'RESTORE_STATE'; state: AppState }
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
  | { type: 'SET_COLOR_SCHEME'; scheme: ColorScheme }
  | { type: 'SET_FONT'; font: FontChoice }
  | { type: 'SET_MONTH'; month: string }
  | { type: 'RESET_DEMO' }
  | { type: 'CLEAR_ALL' }
  // Profile actions: handled by the model reducer below, never by the
  // single-profile reducer (its default case returns state unchanged).
  | { type: 'SWITCH_PROFILE'; id: string }
  | { type: 'CREATE_PROFILE'; name: string; kind: ProfileKind; preset: PresetId; currency: CurrencyCode }
  | { type: 'RENAME_PROFILE'; id: string; name: string }
  | { type: 'DELETE_PROFILE'; id: string }
  | { type: 'RESTORE_MODEL'; model: ProfilesModel }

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
    case 'RESTORE_TRANSACTION': {
      // Undo of a delete: restore the exact transaction at its original
      // position. A no-op when the id is already back (double-undo).
      const tx = sanitizeTransaction(action.tx, state.month)
      if (!tx) return state
      if (state.transactions.some((t) => t.id === tx.id)) return state
      const index = Math.max(0, Math.min(Math.trunc(action.index) || 0, state.transactions.length))
      const transactions = [...state.transactions]
      transactions.splice(index, 0, tx)
      return { ...state, transactions }
    }
    case 'ADD_RECURRING_RULE': {
      const rule = sanitizeRecurringRule(action.rule)
      if (!rule) return state
      if (state.recurringRules.some((r) => r.id === rule.id)) rule.id = uid()
      return { ...state, recurringRules: [...state.recurringRules, rule] }
    }
    case 'UPDATE_RECURRING_RULE': {
      const rule = sanitizeRecurringRule(action.rule)
      if (!rule) return state
      return {
        ...state,
        recurringRules: state.recurringRules.map((r) => (r.id === rule.id ? rule : r)),
      }
    }
    case 'DELETE_RECURRING_RULE':
      return { ...state, recurringRules: state.recurringRules.filter((r) => r.id !== action.id) }
    case 'RESTORE_STATE': {
      // Backup import: the payload was already fully validated by
      // parseBackup (same strict rules as loadInitial). Only a basic
      // shape check here, so a hostile dispatch can never replace
      // state with garbage.
      const s = action.state as unknown
      if (typeof s !== 'object' || s === null || Array.isArray(s)) return state
      const st = s as AppState
      if (!Array.isArray(st.transactions) || !Array.isArray(st.recurringRules)) return state
      if (typeof st.month !== 'string' || !isValidMonth(st.month)) return state
      // Old backups predate the history field — keep the current
      // history rather than dropping it.
      const previousYear =
        typeof st.previousYear === 'object' && st.previousYear !== null &&
        Array.isArray((st.previousYear as { months?: unknown }).months)
          ? st.previousYear
          : state.previousYear
      return { ...st, previousYear }
    }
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
    case 'SET_COLOR_SCHEME':
      return isColorScheme(action.scheme)
        ? { ...state, settings: { ...state.settings, colorScheme: action.scheme } }
        : state
    case 'SET_FONT':
      return isFont(action.font)
        ? { ...state, settings: { ...state.settings, font: action.font } }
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

/**
 * --- Multi-profile model ---
 *
 * The single-profile reducer above is unchanged (the test harnesses
 * extract it verbatim). Profiles live one level up: the provider
 * keeps a ProfilesModel and derives the AppState view the components
 * already use. Data actions run through the single-profile reducer
 * on that view and are written back into the active profile;
 * language / bill-alert window / colour scheme are global, currency
 * is per profile.
 */
function modelReducer(model: ProfilesModel, action: Action): ProfilesModel {
  switch (action.type) {
    case 'SWITCH_PROFILE': {
      if (!model.profiles.some((p) => p.id === action.id)) return model
      return { ...model, activeProfileId: action.id }
    }
    case 'CREATE_PROFILE': {
      const preset = isPresetId(action.preset) ? action.preset : 'blank'
      const kind = action.kind === 'personal' || action.kind === 'family' ||
        action.kind === 'organization' || action.kind === 'custom'
        ? action.kind
        : presetKind(preset)
      const profile = createProfile(
        action.name,
        preset,
        isSupportedCurrency(action.currency) ? action.currency : 'USD',
        kind,
      )
      return {
        ...model,
        profiles: [...model.profiles, profile],
        activeProfileId: profile.id,
      }
    }
    case 'RENAME_PROFILE': {
      const name = action.name.trim()
      if (!name) return model
      return {
        ...model,
        profiles: model.profiles.map((p) => (p.id === action.id ? { ...p, name } : p)),
      }
    }
    case 'DELETE_PROFILE': {
      // The last profile can never be deleted — deleting it would
      // leave the app with no books at all.
      if (model.profiles.length <= 1) return model
      const profiles = model.profiles.filter((p) => p.id !== action.id)
      if (profiles.length === model.profiles.length) return model
      return {
        ...model,
        profiles,
        activeProfileId:
          model.activeProfileId === action.id ? profiles[0].id : model.activeProfileId,
      }
    }
    case 'RESTORE_MODEL': {
      // Backup import at model level: a sanitised model replaces the
      // whole store; an unusable one leaves current data untouched.
      return sanitizeModel(action.model) ?? model
    }
    case 'RESET_DEMO': {
      // Reset re-seeds the active profile's own preset. The migrated
      // default profile is the exception: it restores the demo data
      // (with transactions), exactly as the single-profile app did.
      const active = model.profiles.find((p) => p.id === model.activeProfileId) ?? model.profiles[0]
      const data =
        active.id === 'profile-default'
          ? profileDataFromState(demoData())
          : seedPreset(active.preset, profileDataFromState(demoData()))
      return {
        ...model,
        profiles: model.profiles.map((p) => (p.id === active.id ? { ...p, data } : p)),
      }
    }
    default: {
      // Every other action is a data/global-settings action: run the
      // hardened single-profile reducer on the derived view, then
      // write the result back (books -> active profile, currency ->
      // that profile, language/alerts/scheme -> global settings).
      const next = reducer(appStateFromModel(model), action)
      return applyAppStateToModel(model, next)
    }
  }
}

/** Load the multi-profile store. First run migrates the old
 *  single-profile store (v1 key) into a default Personal profile
 *  with all of its data intact; a corrupt model falls back the same
 *  way, so startup can never crash on stored state. */
function loadProfiles(): ProfilesModel {
  try {
    const raw = localStorage.getItem(PROFILES_KEY)
    if (raw) {
      const clean = sanitizeModel(JSON.parse(raw))
      if (clean) return clean
    }
  } catch {
    // fall through to migration / demo fallback
  }
  try {
    return modelFromAppState(loadInitial())
  } catch {
    return demoModel()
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
    // Recurring rules: sanitised inline (this function is extracted
    // verbatim by the test harnesses, so it may only use the helpers
    // passed into that closure). A rule with a bad amount, bad day or
    // bad start month is dropped; the demo seed has no rules.
    const recurringRules = validList(parsed.recurringRules, [] as RecurringRule[])
      .map((raw) => {
        if (!isObject(raw)) return null
        const amount = sanitizeAmount(raw.amount)
        if (amount === null) return null
        if (!isValidMonth(raw.startMonth)) return null
        const dayOfMonth = safeInt(raw.dayOfMonth, 1, 31, 0)
        if (dayOfMonth < 1) return null
        const endMonth = isValidMonth(raw.endMonth) ? (raw.endMonth as string) : undefined
        if (endMonth && endMonth < (raw.startMonth as string)) return null
        const occurrences =
          typeof raw.occurrences === 'number' && Number.isFinite(raw.occurrences) && raw.occurrences >= 1
            ? Math.trunc(raw.occurrences)
            : undefined
        return {
          id: safeString(raw.id) || uid(),
          name: safeString(raw.name),
          type: raw.type === 'Income' ? 'Income' : 'Expense',
          amount,
          category: safeString(raw.category),
          dayOfMonth,
          startMonth: raw.startMonth as string,
          ...(endMonth ? { endMonth } : {}),
          ...(occurrences !== undefined ? { occurrences } : {}),
          currency: isSupportedCurrency(raw.currency) ? raw.currency : 'USD',
          exchange_rate:
            typeof raw.exchange_rate === 'number' && Number.isFinite(raw.exchange_rate) && raw.exchange_rate > 0
              ? raw.exchange_rate
              : 1,
          payment_method:
            raw.payment_method === 'Card' || raw.payment_method === 'Bank Transfer'
              ? raw.payment_method
              : 'Cash',
        } as RecurringRule
      })
      .filter((r): r is RecurringRule => r !== null)
    // Previous-year totals-only history: parsed inline for the same
    // reason (extracted verbatim by the harnesses). Each month needs a
    // valid YYYY-MM and non-negative totals; anything unusable falls
    // back to the demo year's history.
    const previousYear = (() => {
      const py = parsed.previousYear
      if (!isObject(py)) return demo.previousYear
      const year =
        typeof py.year === 'number' && Number.isFinite(py.year) ? Math.trunc(py.year) : demo.previousYear.year
      const months = validList<Record<string, unknown>>(py.months, [])
        .map((m) => {
          if (!isObject(m) || !isValidMonth(m.month)) return null
          return {
            month: m.month as string,
            income: safeNonNegative(m.income),
            expenses: safeNonNegative(m.expenses),
          }
        })
        .filter((m): m is { month: string; income: number; expenses: number } => m !== null)
      return months.length ? { year, months } : demo.previousYear
    })()
    return {
      month,
      transactions,
      recurringRules,
      previousYear,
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
        colorScheme: isColorScheme(settingsRaw.colorScheme) ? settingsRaw.colorScheme : 'teal-gold',
        font: isFont(settingsRaw.font) ? settingsRaw.font : 'system',
      },
    }
  } catch {
    return demoData()
  }
}

export interface LastDeleted {
  tx: Transaction
  /** Index the transaction had in state.transactions, for exact restore. */
  index: number
}

/** How long the Undo toast stays up after a delete (milliseconds). */
export const UNDO_TIMEOUT_MS = 8000

interface StoreValue {
  /** Derived view of the ACTIVE profile (the shape every component
   *  already uses): its books + global settings + its currency. */
  state: AppState
  /** The whole multi-profile store (for backup export / Settings). */
  model: ProfilesModel
  profiles: ProfilesModel['profiles']
  activeProfileId: string
  dispatch: React.Dispatch<Action>
  /** The most recently deleted transaction, while Undo is available. */
  lastDeleted: LastDeleted | null
  /** Delete a transaction and arm Undo for it (replaces any pending undo). */
  deleteTransaction: (id: string) => void
  /** Restore the pending deleted transaction at its original position. */
  undoDelete: () => void
}

const StoreContext = createContext<StoreValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [model, dispatch] = useReducer(modelReducer, undefined, loadProfiles)
  // Derived view: recomputed only when the model changes.
  const state = useMemo(() => appStateFromModel(model), [model])
  const [lastDeleted, setLastDeleted] = useState<LastDeleted | null>(null)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  function clearUndoTimer() {
    if (undoTimer.current !== null) {
      clearTimeout(undoTimer.current)
      undoTimer.current = null
    }
  }

  function deleteTransaction(id: string) {
    const index = state.transactions.findIndex((t) => t.id === id)
    if (index < 0) return
    const tx = state.transactions[index]
    dispatch({ type: 'DELETE_TRANSACTION', id })
    // Deleting again replaces the pending undo, and restarts the clock.
    clearUndoTimer()
    setLastDeleted({ tx, index })
    undoTimer.current = setTimeout(() => setLastDeleted(null), UNDO_TIMEOUT_MS)
  }

  function undoDelete() {
    if (!lastDeleted) return
    clearUndoTimer()
    dispatch({ type: 'RESTORE_TRANSACTION', tx: lastDeleted.tx, index: lastDeleted.index })
    setLastDeleted(null)
  }

  // Recurring generation: on load, when the month changes, and when a
  // rule is added/edited, create the occurrences due for the current
  // month that do not exist yet. Generation is idempotent (deterministic
  // ids + an existence check), so re-running it can never duplicate.
  // It only dispatches ADD_TRANSACTION, so the hardened reducer path
  // (sanitise + duplicate-id guard) applies to generated rows too.
  useEffect(() => {
    const missing = dueOccurrences(state.recurringRules, state.transactions, state.month)
    for (const tx of missing) dispatch({ type: 'ADD_TRANSACTION', tx })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.month, state.recurringRules, state.transactions])

  useEffect(() => {
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(model))
    } catch {
      // storage full or unavailable — app keeps working in memory
    }
  }, [model])

  const value = useMemo(
    () => ({
      state, model, profiles: model.profiles, activeProfileId: model.activeProfileId,
      dispatch, lastDeleted, deleteTransaction, undoDelete,
    }),
    // deleteTransaction/undoDelete close over the current state; they are
    // recreated every render, so the memo must follow state too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, model, lastDeleted],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}
