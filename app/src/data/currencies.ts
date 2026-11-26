/**
 * Currency support for the Monthly Budget Planner.
 *
 * All amounts are stored internally in USD (the demo data stays USD:
 * $3,550 income / $2,131 expenses / $1,419 net). Amounts are converted
 * ONLY for display.
 *
 * Rates are LIVE by default: the app fetches them on load from
 * https://open.er-api.com/v6/latest/USD (fallback:
 * https://api.frankfurter.app/latest?from=USD), caches them in
 * localStorage, and refreshes at most once per hour — see
 * src/state/rates.tsx. The fixed table below is only the OFFLINE
 * fallback, used when the fetch fails and there is no cached rate.
 */
export type CurrencyCode =
  | 'USD' | 'EUR' | 'GBP' | 'PKR' | 'INR' | 'AED' | 'CAD' | 'AUD'
  | 'JPY' | 'CNY' | 'SAR' | 'TRY' | 'BDT' | 'NGN' | 'KES'

export interface CurrencyInfo {
  code: CurrencyCode
  label: string
  /** Units of this currency per 1 USD (fixed demo rate). */
  ratePerUsd: number
}

export const CURRENCIES: CurrencyInfo[] = [
  { code: 'USD', label: 'US Dollar', ratePerUsd: 1 },
  { code: 'EUR', label: 'Euro', ratePerUsd: 0.92 },
  { code: 'GBP', label: 'British Pound', ratePerUsd: 0.79 },
  { code: 'PKR', label: 'Pakistani Rupee', ratePerUsd: 278 },
  { code: 'INR', label: 'Indian Rupee', ratePerUsd: 83.5 },
  { code: 'AED', label: 'UAE Dirham', ratePerUsd: 3.67 },
  { code: 'CAD', label: 'Canadian Dollar', ratePerUsd: 1.36 },
  { code: 'AUD', label: 'Australian Dollar', ratePerUsd: 1.52 },
  { code: 'JPY', label: 'Japanese Yen', ratePerUsd: 149 },
  { code: 'CNY', label: 'Chinese Yuan', ratePerUsd: 7.2 },
  { code: 'SAR', label: 'Saudi Riyal', ratePerUsd: 3.75 },
  { code: 'TRY', label: 'Turkish Lira', ratePerUsd: 32.5 },
  { code: 'BDT', label: 'Bangladeshi Taka', ratePerUsd: 110 },
  { code: 'NGN', label: 'Nigerian Naira', ratePerUsd: 1500 },
  { code: 'KES', label: 'Kenyan Shilling', ratePerUsd: 129 },
]

export const DEFAULT_CURRENCY: CurrencyCode = 'USD'

/** Fixed fallback rates (per 1 USD) — used only when live rates are unavailable. */
const FIXED_RATES: Record<CurrencyCode, number> = Object.fromEntries(
  CURRENCIES.map((c) => [c.code, c.ratePerUsd]),
) as Record<CurrencyCode, number>

/** Live rates fetched at runtime (see src/state/rates.tsx). Null = not loaded yet. */
let liveRates: Partial<Record<CurrencyCode, number>> | null = null

export function setLiveRates(rates: Partial<Record<CurrencyCode, number>> | null): void {
  if (!rates || typeof rates !== 'object') { liveRates = null; return }
  // Only finite, positive, known-code rates are kept: a live payload
  // with 1e999 parses to Infinity, and Infinity used to reach the UI
  // as "€∞" through rateFor.
  const clean: Partial<Record<CurrencyCode, number>> = {}
  for (const code of CURRENCIES.map((c) => c.code)) {
    const v = (rates as Record<string, unknown>)[code]
    if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1e7) clean[code] = v
  }
  liveRates = clean
}

export function getLiveRates(): Partial<Record<CurrencyCode, number>> | null {
  return liveRates
}

export function rateFor(code: CurrencyCode): number {
  const live = liveRates?.[code]
  if (typeof live === 'number' && Number.isFinite(live) && live > 0) return live
  return FIXED_RATES[code] ?? 1
}

/** Convert an amount stored in USD to the display currency. */
export function convertFromUsd(amountUsd: number, code: CurrencyCode): number {
  if (typeof amountUsd !== 'number' || !Number.isFinite(amountUsd)) return 0
  return amountUsd * rateFor(code)
}

/** Is `code` one of the 15 supported currency codes? */
export function isSupportedCurrency(code: unknown): code is CurrencyCode {
  return typeof code === 'string' && CURRENCIES.some((c) => c.code === code)
}

/**
 * Format a USD amount in the given currency, with the correct symbol,
 * code and locale formatting (Intl.NumberFormat). Zero-decimal
 * currencies such as JPY are handled by Intl automatically.
 * Unknown codes fall back to USD and non-finite amounts to $0.00,
 * so a corrupt saved currency can never throw (Intl throws RangeError
 * for invalid codes and TypeError for undefined).
 */
export function formatCurrency(amountUsd: number, code: CurrencyCode): string {
  const safeCode: CurrencyCode = isSupportedCurrency(code) ? code : 'USD'
  let safeAmount = typeof amountUsd === 'number' && Number.isFinite(amountUsd) ? amountUsd : 0
  if (safeAmount === 0) safeAmount = 0 // normalise -0 so it never renders "-$0.00"
  let converted = convertFromUsd(safeAmount, safeCode)
  if (!Number.isFinite(converted)) converted = safeAmount // defensive: never format Infinity
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: safeCode,
  }).format(converted)
}
