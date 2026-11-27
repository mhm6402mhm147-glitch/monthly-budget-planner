import type {
  AppState, GlobalSettings, Profile, ProfileData, ProfilesModel,
} from '../types'
import { isSupportedCurrency, type CurrencyCode } from '../data/currencies'
import { isColorScheme } from '../data/colorSchemes'
import { isFont } from '../data/fonts'
import { isPresetId, isProfileKind, seedPreset, presetKind } from '../data/presets'
import type { PresetId, ProfileKind } from '../types'
import { demoData } from '../data/demoData'
import {
  isValidMonth, sanitizeAmount, sanitizeDay, safeInt, safeNonNegative,
  safeNumber, safeString,
} from '../utils/validation'
import { uid } from '../utils/format'

export const PROFILES_KEY = 'monthly-budget-planner-profiles-v1'

/** Split an old-shape AppState into its per-profile books. */
export function profileDataFromState(state: AppState): ProfileData {
  return {
    month: state.month,
    transactions: state.transactions,
    recurringRules: state.recurringRules,
    previousYear: state.previousYear,
    budgets: state.budgets,
    bills: state.bills,
    subscriptions: state.subscriptions,
    debts: state.debts,
    goals: state.goals,
    assets: state.assets,
    meals: state.meals,
    groceries: state.groceries,
    challengeWeeks: state.challengeWeeks,
  }
}

/** The derived single-profile view every component already uses:
 *  the active profile's books + global settings, with the profile's
 *  own currency in the currency slot. */
export function appStateFromModel(model: ProfilesModel): AppState {
  const active = model.profiles.find((p) => p.id === model.activeProfileId) ?? model.profiles[0]
  return {
    ...active.data,
    settings: {
      language: model.settings.language,
      billAlertDays: model.settings.billAlertDays,
      currency: active.currency,
      colorScheme: model.settings.colorScheme,
      font: model.settings.font ?? 'system',
    },
  }
}

/** Write a derived AppState back into the model: books go to the
 *  active profile, currency to that profile, the rest of settings
 *  to the shared global settings. */
export function applyAppStateToModel(model: ProfilesModel, state: AppState): ProfilesModel {
  const profiles = model.profiles.map((p) =>
    p.id === model.activeProfileId
      ? { ...p, currency: state.settings.currency, data: profileDataFromState(state) }
      : p,
  )
  return {
    profiles,
    activeProfileId: model.activeProfileId,
    settings: {
      language: state.settings.language,
      billAlertDays: state.settings.billAlertDays,
      colorScheme: state.settings.colorScheme,
      font: state.settings.font ?? 'system',
    },
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function validList(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.filter(isObject)
}

/** Sanitise one profile's books. Same rules as loadInitial/backup:
 *  bad rows are dropped, bad scalars fall back — never throw. A
 *  profile whose data is not an object at all gets a fresh blank
 *  seed, so one corrupt profile can never break startup. */
export function sanitizeProfileData(raw: unknown, preset: PresetId): ProfileData {
  const fallback = seedPreset(preset, profileDataFromState(demoData()))
  if (!isObject(raw)) return fallback
  const month = isValidMonth(raw.month) ? (raw.month as string) : '2026-11'
  const transactions = validList(raw.transactions)
    .map((tx) => {
      const amount = sanitizeAmount(tx.amount)
      if (amount === null) return null
      const txMonth = isValidMonth(tx.month) ? (tx.month as string) : month
      const day = sanitizeDay(tx.date, txMonth)
      if (day === null) return null
      return {
        id: safeString(tx.id) || uid(),
        name: safeString(tx.name),
        type: (tx.type === 'Income' ? 'Income' : 'Expense') as 'Income' | 'Expense',
        amount,
        category: safeString(tx.category),
        date: day,
        month: txMonth,
        currency: isSupportedCurrency(tx.currency) ? tx.currency : 'USD',
        exchange_rate:
          typeof tx.exchange_rate === 'number' && Number.isFinite(tx.exchange_rate) && tx.exchange_rate > 0
            ? tx.exchange_rate
            : 1,
        payment_method: (tx.payment_method === 'Card' || tx.payment_method === 'Bank Transfer'
          ? tx.payment_method
          : 'Cash') as 'Cash' | 'Card' | 'Bank Transfer',
      }
    })
    .filter((t): t is NonNullable<typeof t> => t !== null)
  const recurringRules = validList(raw.recurringRules)
    .map((r) => {
      const amount = sanitizeAmount(r.amount)
      if (amount === null || !isValidMonth(r.startMonth)) return null
      const dayOfMonth = safeInt(r.dayOfMonth, 1, 31, 0)
      if (dayOfMonth < 1) return null
      return {
        id: safeString(r.id) || uid(),
        name: safeString(r.name),
        type: (r.type === 'Income' ? 'Income' : 'Expense') as 'Income' | 'Expense',
        amount,
        category: safeString(r.category),
        dayOfMonth,
        startMonth: r.startMonth as string,
        currency: isSupportedCurrency(r.currency) ? r.currency : 'USD',
        exchange_rate:
          typeof r.exchange_rate === 'number' && Number.isFinite(r.exchange_rate) && r.exchange_rate > 0
            ? r.exchange_rate
            : 1,
        payment_method: (r.payment_method === 'Card' || r.payment_method === 'Bank Transfer'
          ? r.payment_method
          : 'Cash') as 'Cash' | 'Card' | 'Bank Transfer',
      }
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
  const py = isObject(raw.previousYear) ? raw.previousYear : null
  const prevMonths = py && Array.isArray(py.months)
    ? (py.months as unknown[])
        .map((m) => {
          if (!isObject(m) || !isValidMonth(m.month)) return null
          return {
            month: m.month as string,
            income: safeNonNegative(m.income),
            expenses: safeNonNegative(m.expenses),
          }
        })
        .filter((m): m is { month: string; income: number; expenses: number } => m !== null)
    : []
  return {
    month,
    transactions,
    recurringRules,
    previousYear: {
      year:
        py && typeof py.year === 'number' && Number.isFinite(py.year)
          ? Math.trunc(py.year)
          : 2025,
      months: prevMonths,
    },
    budgets: validList(raw.budgets).map((b) => ({
      id: safeString(b.id) || uid(), name: safeString(b.name), amount: safeNonNegative(b.amount),
    })),
    bills: validList(raw.bills).map((b) => ({
      id: safeString(b.id) || uid(), name: safeString(b.name), amount: safeNonNegative(b.amount),
      dueDay: safeInt(b.dueDay, 1, 31, 1), category: safeString(b.category),
      paid: b.paid === true,
    })),
    subscriptions: validList(raw.subscriptions).map((s) => ({
      id: safeString(s.id) || uid(), name: safeString(s.name), amount: safeNonNegative(s.amount),
      cycle: s.cycle === 'Yearly' ? 'Yearly' : 'Monthly',
      category: safeString(s.category),
    })),
    debts: validList(raw.debts).map((d) => ({
      id: safeString(d.id) || uid(), name: safeString(d.name),
      remaining: safeNonNegative(d.remaining), target: safeNonNegative(d.target),
      interestRate: Math.min(100, Math.max(0, safeNumber(d.interestRate))),
    })),
    goals: validList(raw.goals).map((g) => ({
      id: safeString(g.id) || uid(), name: safeString(g.name),
      saved: safeNonNegative(g.saved), target: safeNonNegative(g.target),
    })),
    assets: validList(raw.assets).map((a) => ({
      id: safeString(a.id) || uid(), name: safeString(a.name), amount: safeNonNegative(a.amount),
      kind: a.kind === 'Liability' ? 'Liability' : 'Asset',
    })),
    meals: validList(raw.meals).map((m) => ({
      id: safeString(m.id) || uid(), day: safeString(m.day),
      slot: ['Breakfast', 'Lunch', 'Dinner'].includes(m.slot as string) ? (m.slot as 'Breakfast' | 'Lunch' | 'Dinner') : 'Dinner',
      name: safeString(m.name),
    })),
    groceries: validList(raw.groceries).map((g) => ({
      id: safeString(g.id) || uid(), name: safeString(g.name),
      qty: Math.max(1, safeInt(g.qty, 1, 9999, 1)), amount: safeNonNegative(g.amount),
      bought: g.bought === true,
    })),
    challengeWeeks: validList(raw.challengeWeeks).map((w) => ({
      week: safeInt(w.week, 1, 52, 1), amount: safeNonNegative(w.amount), done: w.done === true,
    })),
  }
}

/** Sanitise one stored profile; null when it has no usable id. */
export function sanitizeProfile(raw: unknown): Profile | null {
  if (!isObject(raw)) return null
  const id = safeString(raw.id)
  if (!id) return null
  const preset: PresetId = isPresetId(raw.preset) ? raw.preset : 'blank'
  const name = safeString(raw.name) || 'Profile'
  return {
    id,
    name,
    kind: isProfileKind(raw.kind) ? raw.kind : 'custom',
    preset,
    currency: isSupportedCurrency(raw.currency) ? raw.currency : 'USD',
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString().slice(0, 10),
    data: sanitizeProfileData(raw.data, preset),
  }
}

/** Sanitise a whole stored model; null when it cannot be used at all
 *  (not an object, no usable profiles). Duplicate ids are dropped. */
export function sanitizeModel(raw: unknown): ProfilesModel | null {
  if (!isObject(raw)) return null
  const seen = new Set<string>()
  const profiles = validList(raw.profiles)
    .map((p) => sanitizeProfile(p))
    .filter((p): p is Profile => {
      if (!p || seen.has(p.id)) return false
      seen.add(p.id)
      return true
    })
  if (profiles.length === 0) return null
  const settingsRaw = isObject(raw.settings) ? raw.settings : {}
  const settings: GlobalSettings = {
    language: ['en', 'fr', 'es', 'nl', 'de', 'it', 'pt', 'ar', 'zh', 'hi', 'ur'].includes(settingsRaw.language as string)
      ? (settingsRaw.language as GlobalSettings['language'])
      : 'en',
    billAlertDays: safeInt(settingsRaw.billAlertDays, 1, 30, 7),
    colorScheme: isColorScheme(settingsRaw.colorScheme)
      ? settingsRaw.colorScheme
      : 'teal-gold',
    font: isFont(settingsRaw.font) ? settingsRaw.font : 'system',
  }
  const activeProfileId =
    typeof raw.activeProfileId === 'string' && profiles.some((p) => p.id === raw.activeProfileId)
      ? raw.activeProfileId
      : profiles[0].id
  return { profiles, activeProfileId, settings }
}

/** A fresh model with one default Personal profile holding the demo
 *  data (used on first run and as the never-crash fallback). */
export function demoModel(): ProfilesModel {
  const demo = demoData()
  return {
    profiles: [
      {
        id: 'profile-default',
        name: 'Personal',
        kind: 'personal',
        preset: 'personal',
        currency: demo.settings.currency,
        createdAt: new Date().toISOString().slice(0, 10),
        data: profileDataFromState(demo),
      },
    ],
    activeProfileId: 'profile-default',
    settings: {
      language: demo.settings.language,
      billAlertDays: demo.settings.billAlertDays,
      colorScheme: demo.settings.colorScheme,
      font: demo.settings.font ?? 'system',
    },
  }
}

/** Migration: an old single-profile AppState becomes a model with one
 *  Personal profile holding all of its data. */
export function modelFromAppState(state: AppState): ProfilesModel {
  return {
    profiles: [
      {
        id: 'profile-default',
        name: 'Personal',
        kind: 'personal',
        preset: 'personal',
        currency: state.settings.currency,
        createdAt: new Date().toISOString().slice(0, 10),
        data: profileDataFromState(state),
      },
    ],
    activeProfileId: 'profile-default',
    settings: {
      language: state.settings.language,
      billAlertDays: state.settings.billAlertDays,
      colorScheme: state.settings.colorScheme,
      font: state.settings.font ?? 'system',
    },
  }
}

/** Create a new profile seeded from a preset. The kind defaults to
 *  the preset's kind (wedding -> family, organization -> organization)
 *  but the caller may override it. */
export function createProfile(
  name: string,
  preset: PresetId,
  currency: CurrencyCode,
  kind?: ProfileKind,
): Profile {
  const demo = profileDataFromState(demoData())
  return {
    id: uid(),
    name: name.trim() || 'Profile',
    kind: kind !== undefined && isProfileKind(kind) ? kind : presetKind(preset),
    preset,
    currency,
    createdAt: new Date().toISOString().slice(0, 10),
    data: seedPreset(preset, demo),
  }
}
