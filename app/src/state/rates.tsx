import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CURRENCIES, setLiveRates, type CurrencyCode } from '../data/currencies'

export const RATES_CACHE_KEY = 'monthly-budget-planner-rates-v2'
const ONE_HOUR_MS = 60 * 60 * 1000

// All 154 supported codes. Kept as a module-level constant (rather
// than inlined in pickRates) so the test harnesses can extract
// pickRates/readCache verbatim and inject their own CODES list.
const CODES: CurrencyCode[] = CURRENCIES.map((c) => c.code)

export type RatesSource = 'live' | 'cached' | 'fixed'

export interface RatesStatus {
  source: RatesSource
  updatedAt: Date | null
  loading: boolean
  refresh: () => Promise<void>
}

interface CachedRates {
  rates: Partial<Record<CurrencyCode, number>>
  fetchedAt: string
}

function pickRates(raw: unknown): Partial<Record<CurrencyCode, number>> | null {
  if (!raw || typeof raw !== 'object') return null
  const rates = (raw as { rates?: Record<string, unknown> }).rates
  if (!rates || typeof rates !== 'object') return null
  const out: Partial<Record<CurrencyCode, number>> = {}
  for (const code of CODES) {
    const v = rates[code]
    // Finite only: a payload rate of 1e999 parses to Infinity, and
    // Infinity used to pass the `v > 0` check and reach the UI as "€∞".
    // Rates above 1e7 per USD are not real exchange rates either.
    if (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 1e7) out[code] = v
  }
  out.USD = 1
  return Object.keys(out).length > 1 ? out : null
}

const FETCH_TIMEOUT_MS = 8000

/** fetch with a timeout: a hung request aborts instead of leaving
 *  the Refresh button dead for the rest of the session. */
async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    return await fetch(url, { signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function fetchLiveRates(): Promise<Partial<Record<CurrencyCode, number>>> {
  // Primary: open.er-api.com — free, no key.
  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD')
    if (res.ok) {
      const picked = pickRates(await res.json())
      if (picked) return picked
    }
  } catch {
    // fall through to the fallback source (includes AbortError on timeout)
  }
  // Fallback: Frankfurter — free, no key.
  const res = await fetchWithTimeout('https://api.frankfurter.app/latest?from=USD')
  if (!res.ok) throw new Error(`Frankfurter request failed: ${res.status}`)
  const picked = pickRates(await res.json())
  if (!picked) throw new Error('No usable rates in Frankfurter response')
  return picked
}

function readCache(): CachedRates | null {
  try {
    const raw = localStorage.getItem(RATES_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedRates
    if (!parsed?.rates || !parsed.fetchedAt) return null
    // A corrupt fetchedAt ("garbage") used to pass through and become
    // an Invalid Date in Settings ("last update: Invalid Date", and the
    // stale check silently treated it as fresh). Rates are re-validated
    // through pickRates so a hand-edited cache can't inject Infinity.
    const when = new Date(parsed.fetchedAt)
    if (Number.isNaN(when.getTime())) return null
    const rates = pickRates({ rates: parsed.rates })
    if (!rates) return null
    return { rates, fetchedAt: when.toISOString() }
  } catch {
    return null
  }
}

const RatesContext = createContext<RatesStatus>({
  source: 'fixed',
  updatedAt: null,
  loading: false,
  refresh: async () => {},
})

export function RatesProvider({ children }: { children: ReactNode }) {
  const [source, setSource] = useState<RatesSource>('fixed')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [loading, setLoading] = useState(false)
  const fetching = useRef(false)

  const refresh = useCallback(async (force = false) => {
    if (fetching.current) return
    const cached = readCache()
    if (!force && cached) {
      const age = Date.now() - new Date(cached.fetchedAt).getTime()
      if (age < ONE_HOUR_MS) {
        // Fresh enough — use the cached live rates, no network call.
        setLiveRates(cached.rates)
        setSource('cached')
        setUpdatedAt(new Date(cached.fetchedAt))
        return
      }
    }
    fetching.current = true
    setLoading(true)
    try {
      const rates = await fetchLiveRates()
      const fetchedAt = new Date()
      // Merge over the cached table: the fallback source (Frankfurter)
      // only covers ~30 currencies, so replacing the whole table with
      // it would drop the other ~120 to USD display. Fresh rates win;
      // codes the new payload lacks keep their last known rate.
      const merged = { ...cached?.rates, ...rates }
      setLiveRates(merged)
      try {
        localStorage.setItem(RATES_CACHE_KEY, JSON.stringify({ rates: merged, fetchedAt: fetchedAt.toISOString() }))
      } catch {
        // storage unavailable — live rates still work in memory
      }
      setSource('live')
      setUpdatedAt(fetchedAt)
    } catch {
      // Offline / fetch failed: fall back to cached rates if we have them,
      // otherwise to the fixed table in currencies.ts.
      if (cached) {
        setLiveRates(cached.rates)
        setSource('cached')
        setUpdatedAt(new Date(cached.fetchedAt))
      } else {
        setLiveRates(null)
        setSource('fixed')
        setUpdatedAt(null)
      }
    } finally {
      setLoading(false)
      fetching.current = false
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const value = useMemo<RatesStatus>(
    () => ({ source, updatedAt, loading, refresh: () => refresh(true) }),
    [source, updatedAt, loading, refresh],
  )
  return <RatesContext.Provider value={value}>{children}</RatesContext.Provider>
}

export function useRates(): RatesStatus {
  return useContext(RatesContext)
}
