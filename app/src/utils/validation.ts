/**
 * Shared input/state validation helpers.
 *
 * Everything that comes from localStorage, a form, or a network response
 * passes through here, so one corrupt value can never crash a screen.
 * All functions are pure and total: they never throw, they return a
 * safe fallback (or null when the value must be rejected).
 */

/** Largest single amount the app accepts ($1 billion). Above this,
 *  integer-cent math loses precision, so the value is rejected. */
export const MAX_AMOUNT = 1_000_000_000

/** Strict YYYY-MM with month 01-12. Rejects "2026-13", "2026-00", "garbage". */
export function isValidMonth(month: unknown): month is string {
  return typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)
}

/** Number of days in a YYYY-MM month (28-31). Falls back to 30. */
export function daysInMonth(month: string): number {
  if (!isValidMonth(month)) return 30
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

/** Day-of-month string ("01".."31", also "3") that is a real day of `month`. */
export function isValidDay(day: unknown, month: string): boolean {
  if (typeof day !== 'string' || !/^\d{1,2}$/.test(day)) return false
  const n = Number(day)
  return n >= 1 && n <= daysInMonth(month)
}

/** Normalise a day string to zero-padded "01".."31", or null if invalid. */
export function sanitizeDay(day: unknown, month: string): string | null {
  if (!isValidDay(day, month)) return null
  return String(Number(day)).padStart(2, '0')
}

/**
 * Validate a money amount. Returns the amount rounded to cents, or null
 * when it must be rejected: non-number, NaN, Infinity, negative is
 * allowed by the caller (see allowNegative), zero after rounding
 * (sub-cent, e.g. $0.001), or above MAX_AMOUNT.
 */
export function sanitizeAmount(
  value: unknown,
  opts: { allowNegative?: boolean } = {},
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  if (!opts.allowNegative && value < 0) return null
  if (Math.abs(value) > MAX_AMOUNT) return null
  const rounded = Math.round(value * 100) / 100
  if (rounded === 0) return null
  return rounded
}

/** Coerce a stored money field to a safe finite number (0 on garbage). */
export function safeMoney(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  if (Math.abs(value) > MAX_AMOUNT) return 0
  return Math.round(value * 100) / 100
}

/**
 * Coerce a money field to a safe NON-NEGATIVE amount (0 on garbage or
 * negatives). safeMoney alone lets -5 through, so stored bills, debts,
 * goals and grocery amounts used to survive loadInitial as negatives.
 */
export function safeNonNegative(value: unknown): number {
  return Math.max(0, safeMoney(value))
}

/** Coerce to a safe finite number, 0 on garbage. */
export function safeNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/** Coerce to a string ('' on non-strings, trimmed). */
export function safeString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** Coerce to an integer in [min, max], or `fallback` on garbage. */
export function safeInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const n = Math.trunc(value)
  return Math.min(max, Math.max(min, n))
}
