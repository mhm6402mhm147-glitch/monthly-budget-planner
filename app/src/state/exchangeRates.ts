import { networkAllowed, useNetworkPolicy } from './permission';
import { useEffect, useSyncExternalStore } from 'react';
import { currencies, fixedRates, type Currency } from '../utils/currency';

const key = 'monthly-budget-planner-exchange-rates-v1';
const hour = 3_600_000;
const endpoints = [
  { url: 'https://open.er-api.com/v6/latest/USD', source: 'ExchangeRate-API' },
  { url: 'https://api.frankfurter.app/latest?from=USD', source: 'Frankfurter' },
] as const;
type Source = (typeof endpoints)[number]['source'];
type Quote = { rate: number; updatedAt: number; source: Source };
type Cache = {
  attemptedAt: number;
  updatedAt: number;
  outcome: 'success' | 'failed' | 'pending';
  quotes: Partial<Record<Currency, Quote>>;
};

const emptyCache: Cache = { attemptedAt: 0, updatedAt: 0, outcome: 'failed', quotes: {} };
const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const timestamp = (value: unknown): value is number => positive(value) && value <= Date.now();
const validSource = (value: unknown): value is Source => endpoints.some((endpoint) => endpoint.source === value);

function readCache(): Cache {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Cache> | null;
    if (!stored) return emptyCache;
    const quotes: Cache['quotes'] = {};
    for (const currency of currencies) {
      const quote = stored.quotes?.[currency];
      if (quote && positive(quote.rate) && timestamp(quote.updatedAt) && validSource(quote.source)) {
        quotes[currency] = quote;
      }
    }
    return {
      quotes,
      attemptedAt: timestamp(stored.attemptedAt) ? stored.attemptedAt : 0,
      updatedAt: timestamp(stored.updatedAt) ? stored.updatedAt : 0,
      outcome: stored.outcome === 'success' || stored.outcome === 'pending' ? stored.outcome : 'failed',
    };
  } catch {
    return emptyCache;
  }
}

const isOnline = () => typeof navigator === 'undefined' || navigator.onLine !== false;
let snapshot = { cache: readCache(), online: isOnline(), busy: false, now: Date.now() };
const listeners = new Set<() => void>();

function update(change: Partial<typeof snapshot>) {
  snapshot = { ...snapshot, ...change, now: Date.now() };
  listeners.forEach((listener) => listener());
}

function persist(cache: Cache) {
  try {
    localStorage.setItem(key, JSON.stringify(cache));
  } catch {
    // Requests still use the in-memory cooldown if browser storage is unavailable.
  }
  update({ cache });
}

async function fetchQuotes(endpoint: (typeof endpoints)[number]) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(endpoint.url, { signal: controller.signal });
    if (!response.ok) throw new Error('Exchange-rate request failed');
    const data = (await response.json()) as {
      result?: string;
      base_code?: string;
      base?: string;
      rates?: Record<string, unknown>;
    } | null;
    if (!data || (data.base_code ?? data.base) !== 'USD' || (data.result && data.result !== 'success')) {
      throw new Error('Invalid exchange-rate response');
    }
    const quotes: Cache['quotes'] = {};
    const updatedAt = Date.now();
    for (const currency of currencies) {
      const rate = data.rates?.[currency];
      if (currency !== 'USD' && positive(rate)) quotes[currency] = { rate, updatedAt, source: endpoint.source };
    }
    if (!Object.keys(quotes).length) throw new Error('No supported exchange rates');
    quotes.USD = { rate: 1, updatedAt, source: endpoint.source };
    return { quotes, updatedAt };
  } finally {
    clearTimeout(timer);
  }
}

let refreshedOnOpen = false;
async function requestRates(force = false) {
  if (snapshot.busy || !isOnline()) return;
  // Take the newest cache, including a cooldown started by another tab.
  const stored = readCache();
  if (
    stored.attemptedAt > snapshot.cache.attemptedAt ||
    (stored.attemptedAt === snapshot.cache.attemptedAt && stored.updatedAt > snapshot.cache.updatedAt)
  ) {
    update({ cache: stored });
  }
  const now = Date.now();
  if (!force && now - snapshot.cache.attemptedAt < hour) return;

  update({ busy: true });
  persist({ ...snapshot.cache, attemptedAt: now, outcome: 'pending' });
  try {
    for (const endpoint of endpoints) {
      try {
        const { quotes, updatedAt } = await fetchQuotes(endpoint);
        persist({ ...snapshot.cache, quotes: { ...snapshot.cache.quotes, ...quotes }, updatedAt, outcome: 'success' });
        return;
      } catch {
        // Try the next provider. If both fail, retain any existing quotes.
      }
    }
    persist({ ...snapshot.cache, outcome: 'failed' });
  } finally {
    update({ busy: false });
  }
}

export async function refreshRates(force = false) {
  if (!networkAllowed()) return;
  // Where supported, serialize refresh claims across tabs before checking the localStorage cooldown.
  if (typeof navigator !== 'undefined' && navigator.locks) {
    await navigator.locks.request(key, { ifAvailable: true }, async (lock) => {
      if (lock) await requestRates(force);
    });
    return;
  }
  await requestRates(force);
}

export function useExchangeRateLifecycle() {
  const permission = useNetworkPolicy();
  useEffect(() => {
    if (permission !== 'allow') return;
    const refresh = () => {
      update({ online: isOnline() });
      const first = navigator.onLine !== false && !refreshedOnOpen;
      if (first) refreshedOnOpen = true;
      void refreshRates(first);
    };
    const sync = (event: StorageEvent) => {
      if ((event.key === key || event.key === null) && !snapshot.busy) update({ cache: readCache() });
    };
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    window.addEventListener('storage', sync);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      window.removeEventListener('storage', sync);
      window.clearInterval(timer);
    };
  }, [permission]);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useExchangeRate(currency: Currency) {
  const { cache, online, busy, now } = useSyncExternalStore(subscribe, () => snapshot);
  const quote = cache.quotes[currency];
  const isLive = online && cache.outcome === 'success' && !!quote && quote.updatedAt === cache.updatedAt;
  return {
    rate: currency === 'USD' ? 1 : (quote?.rate ?? fixedRates[currency]),
    quote,
    isLive,
    busy,
    online,
    canRefresh: networkAllowed() && online && !busy && now - cache.attemptedAt >= hour,
    nextRefresh: cache.attemptedAt + hour,
  };
}

export function conversionQuote(from: Currency, to: Currency) {
  const { quotes } = snapshot.cache;
  const old = from === 'USD' ? 1 : quotes[from]?.rate;
  const next = to === 'USD' ? 1 : quotes[to]?.rate;
  if (!old || !next) return;
  const times = [from === 'USD' ? undefined : quotes[from]?.updatedAt, to === 'USD' ? undefined : quotes[to]?.updatedAt];
  const timestamp = Math.min(...times.filter((time): time is number => time !== undefined));
  return { rate: next / old, timestamp };
}
