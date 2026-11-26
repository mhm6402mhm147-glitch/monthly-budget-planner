import { useStore } from '../state/store'
import { formatCurrency, type CurrencyCode } from '../data/currencies'

/** Hook: the user's chosen currency plus a formatter bound to it. */
export function useCurrency(): { currency: CurrencyCode; format: (amountUsd: number) => string } {
  const { state } = useStore()
  const currency = state.settings.currency ?? 'USD'
  return { currency, format: (amountUsd: number) => formatCurrency(amountUsd, currency) }
}
