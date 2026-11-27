import type { AppState, Language, ProfilesModel, Transaction } from '../types'
import { isSupportedCurrency } from '../data/currencies'
import { isColorScheme } from '../data/colorSchemes'
import { isFont } from '../data/fonts'
import { LANGS } from '../i18n/translations'
import { sanitizeRecurringRule } from './recurring'
import {
  isValidMonth, sanitizeAmount, sanitizeDay, safeInt, safeNonNegative,
  safeNumber, safeString,
} from './validation'
import { modelFromAppState, sanitizeModel } from '../state/profiles'

export const BACKUP_VERSION = 2

export interface BackupFile {
  app: 'monthly-budget-planner'
  version: typeof BACKUP_VERSION
  exportedAt: string
  /** The whole multi-profile store (all profiles + active id +
   *  global settings), so a restore never loses a profile. */
  model: ProfilesModel
}

/** Serialise the full multi-profile store as a versioned JSON backup. */
export function buildBackup(model: ProfilesModel): string {
  const file: BackupFile = {
    app: 'monthly-budget-planner',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    model,
  }
  return JSON.stringify(file, null, 2)
}

export function downloadBackup(model: ProfilesModel): void {
  const date = new Date().toISOString().slice(0, 10)
  const blob = new Blob([buildBackup(model)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `monthly-budget-planner-backup-${date}.json`
  a.click()
  URL.revokeObjectURL(url)
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const PAYMENT_METHODS = new Set(['Cash', 'Card', 'Bank Transfer'])
const LANGUAGE_CODES = new Set(LANGS.map((l) => l.code))

/**
 * The same strict rules loadInitial applies to saved state, applied to
 * one transaction: bad id/type/amount/date means the row is rejected.
 * (Duplicated here rather than imported from store.tsx — the store's
 * sanitizers are extracted verbatim by the test harnesses, so utils
 * must not depend on the store module.)
 */
function sanitizeBackupTransaction(raw: unknown, month: string): Transaction | null {
  if (!isObject(raw)) return null
  const amount = sanitizeAmount(raw.amount)
  if (amount === null) return null
  const txMonth = isValidMonth(raw.month) ? (raw.month as string) : month
  const day = sanitizeDay(raw.date, txMonth)
  if (day === null) return null
  return {
    id: safeString(raw.id),
    name: safeString(raw.name),
    type: raw.type === 'Income' ? 'Income' : 'Expense',
    amount,
    category: safeString(raw.category),
    date: day,
    month: txMonth,
    currency: isSupportedCurrency(raw.currency) ? raw.currency : 'USD',
    exchange_rate:
      typeof raw.exchange_rate === 'number' && Number.isFinite(raw.exchange_rate) && raw.exchange_rate > 0
        ? raw.exchange_rate
        : 1,
    payment_method: PAYMENT_METHODS.has(safeString(raw.payment_method))
      ? (raw.payment_method as Transaction['payment_method'])
      : 'Cash',
  }
}

export type BackupResult =
  | { ok: true; model: ProfilesModel }
  | { ok: false; error: string }

/** Validate a version-1 backup's single-profile state with the same
 *  strict rules as before (a bad transaction row rejects the file). */
function parseV1State(raw: unknown): AppState | null {
  if (!isObject(raw)) return null
  const month = isValidMonth(raw.month) ? (raw.month as string) : '2026-11'
  if (!Array.isArray(raw.transactions)) return null
  const transactions: Transaction[] = []
  for (const row of raw.transactions) {
    const tx = sanitizeBackupTransaction(row, month)
    if (!tx || !tx.id) return null
    transactions.push(tx)
  }
  if (new Set(transactions.map((t) => t.id)).size !== transactions.length) return null
  const list = (key: string): unknown[] => {
    if (raw[key] === undefined) return []
    if (!Array.isArray(raw[key])) throw new Error(`${key} is not an array`)
    return raw[key] as unknown[]
  }
  try {
    const recurringRules = list('recurringRules')
      .map((r) => sanitizeRecurringRule(r))
      .filter((r): r is NonNullable<typeof r> => r !== null)
    const settingsRaw = isObject(raw.settings) ? raw.settings : {}
    const pyRaw = isObject(raw.previousYear) ? raw.previousYear : null
    const prevMonths = pyRaw && Array.isArray(pyRaw.months)
      ? (pyRaw.months as unknown[])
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
    const previousYear = {
      year:
        pyRaw && typeof pyRaw.year === 'number' && Number.isFinite(pyRaw.year)
          ? Math.trunc(pyRaw.year)
          : 2025,
      months: prevMonths,
    }
    return {
      month,
      transactions,
      recurringRules,
      previousYear,
      budgets: list('budgets').map((b: any) => ({
        id: safeString(b.id), name: safeString(b.name), amount: safeNonNegative(b.amount),
      })),
      bills: list('bills').map((b: any) => ({
        id: safeString(b.id), name: safeString(b.name), amount: safeNonNegative(b.amount),
        dueDay: safeInt(b.dueDay, 1, 31, 1), category: safeString(b.category),
        paid: b.paid === true,
      })),
      subscriptions: list('subscriptions').map((s: any) => ({
        id: safeString(s.id), name: safeString(s.name), amount: safeNonNegative(s.amount),
        cycle: s.cycle === 'Yearly' ? 'Yearly' : 'Monthly',
        category: safeString(s.category),
      })),
      debts: list('debts').map((d: any) => ({
        id: safeString(d.id), name: safeString(d.name),
        remaining: safeNonNegative(d.remaining), target: safeNonNegative(d.target),
        interestRate: Math.min(100, Math.max(0, safeNumber(d.interestRate))),
      })),
      goals: list('goals').map((g: any) => ({
        id: safeString(g.id), name: safeString(g.name),
        saved: safeNonNegative(g.saved), target: safeNonNegative(g.target),
      })),
      assets: list('assets').map((a: any) => ({
        id: safeString(a.id), name: safeString(a.name), amount: safeNonNegative(a.amount),
        kind: a.kind === 'Liability' ? 'Liability' : 'Asset',
      })),
      meals: list('meals').map((m: any) => ({
        id: safeString(m.id), day: safeString(m.day),
        slot: ['Breakfast', 'Lunch', 'Dinner'].includes(m.slot) ? m.slot : 'Dinner',
        name: safeString(m.name),
      })),
      groceries: list('groceries').map((g: any) => ({
        id: safeString(g.id), name: safeString(g.name),
        qty: Math.max(1, safeInt(g.qty, 1, 9999, 1)), amount: safeNonNegative(g.amount),
        bought: g.bought === true,
      })),
      challengeWeeks: list('challengeWeeks').map((w: any) => ({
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
  } catch (e) {
    return null
  }
}

/**
 * Validate a backup file. Strict by design: anything unparseable, the
 * wrong shape, the wrong version, or a single invalid transaction row
 * rejects the WHOLE file, and the caller must leave current data
 * untouched. A backup the app itself exported always passes.
 * Version 1 backups (single profile, pre-profiles) are accepted and
 * become a one-profile model, so old backups stay restorable.
 */
export function parseBackup(text: string): BackupResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'not valid JSON' }
  }
  if (!isObject(parsed)) return { ok: false, error: 'top level is not an object' }
  if (parsed.version === BACKUP_VERSION) {
    if (!isObject(parsed.model)) return { ok: false, error: 'missing model object' }
    const model = sanitizeModel(parsed.model)
    if (!model) return { ok: false, error: 'backup model is not valid' }
    // Strict import (same contract as v1): a backup that loses
    // transaction rows on sanitise, or carries duplicate ids, is
    // rejected whole. LocalStorage sanitising still drops bad rows
    // one by one — that path is for corrupt local data, not imports.
    const rawProfiles = Array.isArray((parsed.model as { profiles?: unknown }).profiles)
      ? ((parsed.model as { profiles: unknown[] }).profiles as { data?: { transactions?: unknown[] } }[])
      : []
    for (let i = 0; i < rawProfiles.length && i < model.profiles.length; i++) {
      const rawTx = rawProfiles[i]?.data?.transactions
      const cleanTx = model.profiles[i].data.transactions
      if (rawTx !== undefined && !Array.isArray(rawTx)) {
        return { ok: false, error: 'transactions not an array in backup' }
      }
      if (Array.isArray(rawTx) && rawTx.length !== cleanTx.length) {
        return { ok: false, error: 'invalid transaction in backup' }
      }
      const ids = cleanTx.map((t) => t.id)
      if (new Set(ids).size !== ids.length) {
        return { ok: false, error: 'duplicate transaction id in backup' }
      }
    }
    return { ok: true, model }
  }
  if (parsed.version === 1) {
    const state = parseV1State(parsed.state)
    if (!state) return { ok: false, error: 'backup state is not valid' }
    return { ok: true, model: modelFromAppState(state) }
  }
  return { ok: false, error: `unsupported backup version: ${String(parsed.version)}` }
}
