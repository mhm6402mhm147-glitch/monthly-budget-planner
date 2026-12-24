import { fetchRegionalReference, hasRegionalFeed, referenceSnapshot } from './regionTax';
import { useNetworkPolicy } from './permission';
import { useEffect, useState } from 'react';
import { countries } from './profileData';

type Rate = { label: string; rate: number };
type TaxResult = { source: string; rates: Rate[]; updated: number; effective?: string; requiresSelection?: boolean };
const promises = new Map<string, Promise<TaxResult>>();
const keyFor = (country: string, region: string) => 'planner-tax-v2/' + JSON.stringify([country, region]);

export function taxLookup(country: string, region: string) {
  const key = keyFor(country, region);
  if (!promises.has(key)) {
    const task = fetchTax(country, region).then(result => {
      try { localStorage.setItem(key, JSON.stringify(result)); } catch { /* optional cache */ }
      return result;
    });
    promises.set(key, task);
  }
  return promises.get(key)!;
}

async function fetchTax(country: string, region: string): Promise<TaxResult> {
  const fallback = referenceSnapshot(country, region);
  if (fallback && (country === 'BR' || 'requiresSelection' in fallback && fallback.requiresSelection)) return fallback;
  const provider = import.meta.env.VITE_TAX_FEED_URL;
  let value: { rates: Rate[]; source: string; effective?: string };
  if (provider) {
    const url = new URL(provider);
    url.searchParams.set('country', country);
    url.searchParams.set('region', region);
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Tax provider did not return rates');
    value = await response.json();
  } else if (hasRegionalFeed(country, region)) {
    const result = await fetchRegionalReference(country, region);
    if (!result) throw new Error('No regional rates');
    value = result;
  } else if (country === 'GB' && countries.GB.feed) {
    const response = await fetch(countries.GB.feed, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('HMRC source unavailable');
    const data = await response.json();
    const document = new DOMParser().parseFromString(data.details?.body ?? '', 'text/html');
    const rates = Array.from(document.querySelectorAll('tbody tr')).flatMap(row => {
      const cells = Array.from(row.querySelectorAll('th, td'), cell => cell.textContent?.trim() ?? '');
      return cells.length >= 2 && /^(standard|reduced|zero) rate$/i.test(cells[0]) && /^\d+(\.\d+)?%$/.test(cells[1])
        ? [{ label: 'UK VAT · ' + cells[0], rate: Number(cells[1].slice(0, -1)) }] : [];
    });
    value = { rates, source: countries.GB.url };
  } else if (countries[country]?.euVat) {
    const source = countries[country].euVat!;
    const response = await fetch(source, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('EU VAT table is unavailable');
    const document = new DOMParser().parseFromString(await response.text(), 'text/html');
    const code = country === 'GR' ? 'EL' : country;
    const rates = Array.from(document.querySelectorAll('tr')).flatMap(row => {
      const cells = Array.from(row.querySelectorAll('th, td'), cell => cell.textContent?.trim() ?? '');
      return cells.length === 6 && cells[0] === code && /^\d+(?:[.,]\d+)?$/.test(cells[2])
        ? [{ label: cells[1] + ' · standard VAT', rate: Number(cells[2].replace(',', '.')) }] : [];
    });
    value = { rates, source };
  } else {
    const rule = countries[country]?.sourceRules?.find(item => !item.regions ||
      item.regions.some(name => name.toLowerCase() === region.trim().toLowerCase()));
    if (!rule) throw new Error('No automated feed configured for this jurisdiction');
    const response = await fetch(rule.url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Official rates page unavailable');
    const document = new DOMParser().parseFromString(await response.text(), 'text/html');
    document.querySelectorAll('script,style').forEach(element => element.remove());
    const text = document.body.textContent?.replace(/\s+/g, ' ') ?? '';
    const match = text.match(new RegExp(rule.pattern, 'i'));
    if (!match) throw new Error('Published rate could not be verified');
    value = { source: rule.url, rates: [{ label: rule.label, rate: Number(match[1]) }] };
  }
  if (!value || !Array.isArray(value.rates) || !value.rates.length || value.rates.length > 100 ||
      typeof value.source !== 'string' || new URL(value.source).protocol !== 'https:' ||
      value.rates.some(item => typeof item?.label !== 'string' || !Number.isFinite(item.rate) || item.rate < 0 || item.rate > 100)) {
    throw new Error('Tax response was not valid');
  }
  return { rates: value.rates, source: value.source, effective: typeof value.effective === 'string' ? value.effective : undefined, updated: Date.now() };
}

export function useTax(country: string, region: string) {
  const permission = useNetworkPolicy();
  const key = keyFor(country, region);
  const [state, setState] = useState<{ key: string; result?: TaxResult; status: 'checking' | 'live' | 'unavailable' | 'snapshot' }>({ key, status: 'checking' });
  useEffect(() => {
    if (country === 'BR') return;
    let active = true;
    const cached = () => {
      try {
        const result = JSON.parse(localStorage.getItem(key) ?? 'null') as TaxResult | null;
        return result && new URL(result.source).protocol === 'https:' && Array.isArray(result.rates) ? result : undefined;
      } catch { return undefined; }
    };
    function update() {
      setState({ key, result: cached() ?? referenceSnapshot(country, region), status: 'checking' });
      taxLookup(country, region).then(
        result => { if (active) setState({ key, result, status: result.updated ? 'live' : 'snapshot' }); },
        () => { if (active) { const result = cached() ?? referenceSnapshot(country, region); setState({ key, result, status: result?.updated === 0 ? 'snapshot' : 'unavailable' }); } },
      );
    }
    if (permission !== 'allow') {
      const result = cached() ?? referenceSnapshot(country, region);
      setState({ key, result, status: result?.updated === 0 ? 'snapshot' : 'unavailable' });
      return;
    }
    update();
    const retry = () => { promises.delete(key); update(); };
    window.addEventListener('online', retry);
    return () => { active = false; window.removeEventListener('online', retry); };
  }, [key, country, region, permission]);
  if (country === 'BR') return { key, status: 'snapshot' as const, result: referenceSnapshot(country, region) };
  return state.key === key ? state : { key, status: 'checking' as const, result: referenceSnapshot(country, region) };
}
