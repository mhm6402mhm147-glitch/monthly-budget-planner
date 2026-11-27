import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

export const CPI_CACHE_KEY = 'monthly-budget-planner-cpi-v1'
const ONE_HOUR_MS = 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 8000

/** World Bank CPI inflation, annual % — free, no key needed. */
const CPI_URL =
  'https://api.worldbank.org/v2/country/US/indicator/FP.CPI.TOTL.ZG?format=json&per_page=5'

export type CpiSource = 'live' | 'cached' | 'unavailable'

export interface InflationStatus {
  /** Latest annual US CPI inflation in percent, or null when unknown. */
  cpiPct: number | null
  /** The year that value belongs to, or null when unknown. */
  cpiYear: number | null
  source: CpiSource
  updatedAt: Date | null
  loading: boolean
  refresh: () => Promise<void>
}

interface CachedCpi {
  cpiPct: number
  cpiYear: number
  fetchedAt: string
}

async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    return await fetch(url, { signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

/** Pick the most recent non-null value from a World Bank response:
 *  [meta, [{value, date}, ...]] — the rows come newest-first. */
export function pickCpi(raw: unknown): { cpiPct: number; cpiYear: number } | null {
  if (!Array.isArray(raw) || raw.length < 2 || !Array.isArray(raw[1])) return null
  for (const row of raw[1] as unknown[]) {
    if (typeof row !== 'object' || row === null) continue
    const r = row as Record<string, unknown>
    const value = r.value
    const year = Number(r.date)
    if (
      typeof value === 'number' && Number.isFinite(value) &&
      value > -50 && value < 1000 && Number.isInteger(year) && year >= 1960
    ) {
      return { cpiPct: Math.round(value * 100) / 100, cpiYear: year }
    }
  }
  return null
}

async function fetchLiveCpi(): Promise<{ cpiPct: number; cpiYear: number }> {
  const res = await fetchWithTimeout(CPI_URL)
  if (!res.ok) throw new Error(`World Bank request failed: ${res.status}`)
  const picked = pickCpi(await res.json())
  if (!picked) throw new Error('No usable CPI value in World Bank response')
  return picked
}

function readCache(): CachedCpi | null {
  try {
    const raw = localStorage.getItem(CPI_CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachedCpi
    if (typeof parsed?.cpiPct !== 'number' || !Number.isFinite(parsed.cpiPct)) return null
    if (!Number.isInteger(parsed?.cpiYear)) return null
    const when = new Date(parsed.fetchedAt)
    if (Number.isNaN(when.getTime())) return null
    return { cpiPct: parsed.cpiPct, cpiYear: parsed.cpiYear, fetchedAt: when.toISOString() }
  } catch {
    return null
  }
}

const InflationContext = createContext<InflationStatus>({
  cpiPct: null,
  cpiYear: null,
  source: 'unavailable',
  updatedAt: null,
  loading: false,
  refresh: async () => {},
})

export function InflationProvider({ children }: { children: ReactNode }) {
  const [cpiPct, setCpiPct] = useState<number | null>(null)
  const [cpiYear, setCpiYear] = useState<number | null>(null)
  const [source, setSource] = useState<CpiSource>('unavailable')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [loading, setLoading] = useState(false)
  const fetching = useRef(false)

  const refresh = useCallback(async (force = false) => {
    if (fetching.current) return
    const cached = readCache()
    if (!force && cached) {
      const age = Date.now() - new Date(cached.fetchedAt).getTime()
      if (age < ONE_HOUR_MS) {
        setCpiPct(cached.cpiPct)
        setCpiYear(cached.cpiYear)
        setSource('cached')
        setUpdatedAt(new Date(cached.fetchedAt))
        return
      }
    }
    fetching.current = true
    setLoading(true)
    try {
      const picked = await fetchLiveCpi()
      const fetchedAt = new Date()
      setCpiPct(picked.cpiPct)
      setCpiYear(picked.cpiYear)
      setSource('live')
      setUpdatedAt(fetchedAt)
      try {
        localStorage.setItem(
          CPI_CACHE_KEY,
          JSON.stringify({ ...picked, fetchedAt: fetchedAt.toISOString() }),
        )
      } catch {
        // storage unavailable — the value still works in memory
      }
    } catch {
      // Offline / fetch failed: fall back to a cached value if we have
      // one; otherwise report unavailable and the Forecast tab falls
      // back to the user's own year-on-year spending trend.
      if (cached) {
        setCpiPct(cached.cpiPct)
        setCpiYear(cached.cpiYear)
        setSource('cached')
        setUpdatedAt(new Date(cached.fetchedAt))
      } else {
        setCpiPct(null)
        setCpiYear(null)
        setSource('unavailable')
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

  const value = useMemo<InflationStatus>(
    () => ({ cpiPct, cpiYear, source, updatedAt, loading, refresh: () => refresh(true) }),
    [cpiPct, cpiYear, source, updatedAt, loading, refresh],
  )
  return <InflationContext.Provider value={value}>{children}</InflationContext.Provider>
}

export function useInflation(): InflationStatus {
  return useContext(InflationContext)
}
