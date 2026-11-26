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
  return `${safe.toFixed(2)}%`
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function todayDay(): number {
  return new Date().getDate()
}
