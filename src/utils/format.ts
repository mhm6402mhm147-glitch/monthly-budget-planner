import { formatCurrency, type CurrencyCode } from '../data/currencies'

/**
 * Format an amount stored in USD in the given display currency.
 * Default is USD, so existing calls keep working unchanged.
 */
export function formatMoney(amount: number, currency: CurrencyCode = 'USD'): string {
  return formatCurrency(amount, currency)
}

export function formatPercent(value: number): string {
  const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0
  // toFixed(>=1e21) returns "1e+21" — render huge values with grouped
  // digits instead so the KPI stays readable.
  if (Math.abs(safe) >= 1e21) return `${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
  return `${safe.toFixed(2)}%`
}

let uidCounter = 0
export function uid(): string {
  // crypto.randomUUID is collision-proof; the old Date.now() +
  // 6 random base-36 chars had a real birthday-collision risk at
  // 100k+ rows (expected ~2 collisions per 100k ids).
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    // fall through to the timestamp fallback
  }
  uidCounter += 1
  return `${Date.now().toString(36)}-${uidCounter.toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function todayDay(): number {
  return new Date().getDate()
}
