import type { RecurringRule, Transaction } from '../types'
import { isSupportedCurrency, type CurrencyCode } from '../data/currencies'
import {
  daysInMonth, isValidMonth, sanitizeAmount, safeString,
} from './validation'
import { uid } from './format'

/** Compare two YYYY-MM months: -1 / 0 / 1. Both must be valid months. */
export function compareMonths(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** Number of months from `start` to `month` inclusive (1 for the start month itself). */
export function monthsSinceStart(start: string, month: string): number {
  const [sy, sm] = start.split('-').map(Number)
  const [y, m] = month.split('-').map(Number)
  return (y - sy) * 12 + (m - sm) + 1
}

/** Deterministic id for a generated occurrence — the dedup key. */
export function occurrenceId(ruleId: string, month: string): string {
  return `rec-${ruleId}-${month}`
}

/**
 * Sanitise one stored recurring rule; returns null when it must be
 * dropped (bad amount, bad day, bad start month, end before start).
 * Pure and total: never throws.
 */
export function sanitizeRecurringRule(raw: unknown): RecurringRule | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const amount = sanitizeAmount(r.amount)
  if (amount === null) return null
  const startMonth = isValidMonth(r.startMonth) ? (r.startMonth as string) : null
  if (!startMonth) return null
  // Day must be a real day 1-31 as given: safeInt would silently clamp
  // 0 to 1 and 99 to 31, so a bad day would pass as a different day.
  const dayOfMonth =
    typeof r.dayOfMonth === 'number' && Number.isInteger(r.dayOfMonth) &&
    r.dayOfMonth >= 1 && r.dayOfMonth <= 31
      ? r.dayOfMonth
      : 0
  if (dayOfMonth < 1) return null
  const endMonth = isValidMonth(r.endMonth) ? (r.endMonth as string) : undefined
  if (endMonth && compareMonths(endMonth, startMonth) < 0) return null
  const occurrences =
    typeof r.occurrences === 'number' && Number.isFinite(r.occurrences) && r.occurrences >= 1
      ? Math.trunc(r.occurrences)
      : undefined
  const currency: CurrencyCode = isSupportedCurrency(r.currency) ? r.currency : 'USD'
  const rate =
    typeof r.exchange_rate === 'number' && Number.isFinite(r.exchange_rate) && r.exchange_rate > 0
      ? r.exchange_rate
      : 1
  return {
    id: safeString(r.id) || uid(),
    name: safeString(r.name),
    type: r.type === 'Income' ? 'Income' : 'Expense',
    amount,
    category: safeString(r.category),
    dayOfMonth,
    startMonth,
    ...(endMonth ? { endMonth } : {}),
    ...(occurrences !== undefined ? { occurrences } : {}),
    currency,
    exchange_rate: rate,
    payment_method:
      r.payment_method === 'Card' || r.payment_method === 'Bank Transfer'
        ? (r.payment_method as RecurringRule['payment_method'])
        : 'Cash',
  }
}

/** Is `rule` due to generate an occurrence in `month`? (Limits only —
 *  it does not check whether the occurrence already exists.) */
export function isRuleDue(rule: RecurringRule, month: string): boolean {
  if (!isValidMonth(month)) return false
  if (compareMonths(month, rule.startMonth) < 0) return false
  if (rule.endMonth && compareMonths(month, rule.endMonth) > 0) return false
  if (rule.occurrences !== undefined && monthsSinceStart(rule.startMonth, month) > rule.occurrences) {
    return false
  }
  return true
}

/**
 * Occurrences due for `month` that do not already exist in
 * `transactions`. Pure and idempotent: calling it twice (or after a
 * reload) returns the same missing set, never duplicates — an
 * occurrence is missing only when no transaction carries its
 * deterministic id. The day is clamped to the last day of short
 * months (a rule on the 31st lands on Feb 28).
 */
export function dueOccurrences(
  rules: RecurringRule[],
  transactions: Transaction[],
  month: string,
): Transaction[] {
  if (!isValidMonth(month) || !Array.isArray(rules) || !Array.isArray(transactions)) return []
  const existing = new Set(transactions.map((t) => t.id))
  const out: Transaction[] = []
  for (const raw of rules) {
    const rule = sanitizeRecurringRule(raw)
    if (!rule || !isRuleDue(rule, month)) continue
    const id = occurrenceId(rule.id, month)
    if (existing.has(id)) continue
    out.push({
      id,
      name: rule.name,
      type: rule.type,
      amount: rule.amount,
      category: rule.category,
      date: String(Math.min(rule.dayOfMonth, daysInMonth(month))).padStart(2, '0'),
      month,
      currency: rule.currency,
      exchange_rate: rule.exchange_rate,
      payment_method: rule.payment_method,
      recurringRuleId: rule.id,
    })
  }
  return out
}
