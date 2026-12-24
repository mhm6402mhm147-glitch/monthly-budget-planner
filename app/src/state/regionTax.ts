import coverage from '../data/taxCoverage.json';

const states = Object.entries(coverage.usStates).map(([code, values]) => [code, [String(values[0]), Number(values[1])]] as const);
export const californiaSource = 'https://cdtfa.ca.gov/taxes-and-fees/applying-tax-sales-purchases-faq.htm';
function state(region: string) {
  const name = region.trim().toLowerCase();
  return states.find(([code, [label]]) => code.toLowerCase() === name || label.toLowerCase() === name);
}
function stateRate(code: string, label: string, rate: number) {
  const scope = ['CA','NV'].includes(code) ? 'statewide minimum' : 'state-level reference';
  return [{ label: label + ' · ' + scope + ' (local rates may apply)', rate }];
}
type Publication = { source: string; effective: string; rates: { label: string; rate: number }[]; pattern?: string };
const published: Partial<Record<string, Publication>> = coverage.published;
const hst = Object.entries(coverage.canadaHst);
const normalized = (text: string) => text.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

function publication(country: string, region: string): Publication | undefined {
  const key = normalized(region);
  const entry = published[country];
  if (country === 'CA' && entry) {
    const province = hst.find(([code, [name]]) => code.toLowerCase() === key || normalized(String(name)) === key);
    if (province) {
      const [, [name, rate]] = province;
      return { ...entry, rates: [{ label: name + ' HST', rate: Number(rate) }] };
    }
  }
  return entry;
}

export function referenceSnapshot(country: string, region: string) {
  if (country === 'PK' || country === 'IN') {
    const publication = country === 'PK' ? coverage.pakistan : coverage.india;
    return { ...publication, updated: 0 };
  }
  const selected = country === 'US' && state(region);
  if (!selected) {
    if (country === 'US') return {
      source: coverage.usSource, effective: 'Reference table checked 2026-11-28', updated: 0,
      rates: states.flatMap(([code, [label, rate]]) => stateRate(code, label, rate)), requiresSelection: true,
    };
    const reference = publication(country, region);
    if (reference) {
      const { source, effective, rates } = reference;
      return { source, effective, rates, updated: 0 };
    }
    return undefined;
  }
  const [code, [label, rate]] = selected;
  return { source: code === 'CA' ? californiaSource : coverage.usSource, effective: 'Reference table checked 2026-11-28', updated: 0, rates: stateRate(code, label, rate) };
}

async function download(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(16000) });
  if (!response.ok) throw new Error('Publication unavailable');
  return response;
}
async function pdfText(url: string, limit: number, start = 1) {
  const pdf = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const data = await (await download(url)).arrayBuffer();
  if (data.byteLength > 30 * 1024 * 1024) throw new Error('Publication exceeds size limit');
  const document = await pdf.getDocument({ data }).promise;
  try {
    const pages: string[] = [];
    for (let index = start; index <= Math.min(limit, document.numPages); index++) {
      const page = await document.getPage(index);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => 'str' in item ? item.str : '').join(' '));
    }
    return pages.join(' ').replace(/\s+/g, ' ');
  } finally {
    await document.destroy();
  }
}
export function parseNigeriaVatRate(text: string) {
  const raw = text.match(/VAT shall be charged on the value of all taxable supplies at the rate of\s*(\d+(?:[.,]\d+)?)\s*%/i)?.[1];
  return raw === undefined ? undefined : Number(raw.replace(',', '.'));
}
export function parsePakistanSalesTaxRate(text: string) {
  const value = text.match(/tax known as sales tax at the rate of\s*(?:\d{1,4}\s*\[\s*)?(eighteen|seventeen|nineteen|twenty|\d+(?:\.\d+)?)\s*\]?\s*(?:per\s*cent|%)/i)?.[1];
  if (!value) return undefined;
  const words: Record<string, number> = { seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
  return words[value.toLowerCase()] ?? Number(value);
}
export function hasRegionalFeed(country: string, region: string) {
  return ['PK', 'IN', 'NG'].includes(country) || (country === 'US' && !!state(region)) ||
    !!publication(country, region)?.pattern;
}

export async function fetchRegionalReference(country: string, region: string) {
  const reference = publication(country, region);
  if (reference?.pattern || country === 'NG' && reference) {
    const pattern = reference.pattern;
    let text: string;
    if (country === 'NG') text = await pdfText(reference.source, 96, 70);
    else {
      const document = new DOMParser().parseFromString(await (await download(reference.source)).text(), 'text/html');
      document.querySelectorAll('script,style').forEach(element => element.remove());
      text = document.body.textContent?.replace(/\s+/g, ' ') ?? '';
    }
    let rate: number | undefined;
    if (country === 'NG') rate = parseNigeriaVatRate(text);
    else {
      const raw = text.match(new RegExp(pattern!, 'i'))?.[1];
      const chinese: Record<string, number> = { 十二: 12, 十三: 13, 十四: 14, 十五: 15, 十六: 16 };
      rate = raw === undefined ? undefined : chinese[raw] ?? Number(raw.replace(',', '.'));
    }
    if (rate === undefined || !Number.isFinite(rate)) throw new Error('Standard rate could not be verified');
    return { source: reference.source, rates: [{ label: reference.rates[0].label, rate }] };
  }
  if (country === 'PK') {
    const { index, source: baseline, effective } = coverage.pakistan;
    let source = baseline;
    let edition = effective;
    try {
      const listing = new DOMParser().parseFromString(await (await download(index)).text(), 'text/html');
      const candidates = [...listing.querySelectorAll('a[href]')].flatMap(link => {
        const title = link.textContent ?? '';
        const date = title.match(/(\d\d)[./-](\d\d)[./-](20\d\d)/);
        const url = new URL(link.getAttribute('href') ?? '', index);
        if (!date || !/sales tax act/i.test(title) || url.protocol !== 'https:' || url.hostname !== 'download1.fbr.gov.pk' || !url.pathname.toLowerCase().endsWith('.pdf')) return [];
        return [{ source: url.href, edition: date[3] + '-' + date[2] + '-' + date[1] }];
      }).sort((a, b) => b.edition.localeCompare(a.edition));
      if (candidates[0] && candidates[0].edition >= '2026-06-30') {
        source = candidates[0].source;
        edition = 'Consolidated through ' + candidates[0].edition;
      }
    } catch { /* fall back to the verified publication URL */ }
    const text = await pdfText(source, 48);
    const rate = parsePakistanSalesTaxRate(text);
    if (rate === undefined) throw new Error('FBR section 3(1) was not recognized');
    return { source, effective: edition, rates: [{ ...coverage.pakistan.rates[0], rate }] };
  }
  if (country === 'IN') {
    const publication = coverage.india;
    const text = await pdfText(publication.source, 2);
    const schedules = [...text.matchAll(/(\d+(?:\.\d+)?)\s*per\s*cent\.?\s+in respect of goods specified in Schedule\s+(VII|VI|IV|V|III|II|I)\b/gi)];
    if (new Set(schedules.map(match => match[2].toUpperCase())).size !== 7) throw new Error('CBIC schedules were not recognized');
    return { ...publication, rates: schedules.map(match => ({ label: 'IGST goods · Schedule ' + match[2].toUpperCase(), rate: Number(match[1]) })) };
  }
  const selected = country === 'US' && state(region);
  if (!selected) return undefined;
  const [code, [name]] = selected;
  const source = code === 'CA' ? californiaSource : coverage.usSource;
  const document = new DOMParser().parseFromString(await (await download(source)).text(), 'text/html');
  let rate;
  if (code === 'CA') {
    rate = document.body.textContent?.match(/California statewide sales and use tax rate is\s+(\d+(?:\.\d+)?)\s*(?:%|percent)/i)?.[1];
  } else {
    for (const row of document.querySelectorAll('tr')) {
      const cells = row.querySelectorAll('th, td');
      if (cells[0]?.textContent?.trim().toLowerCase() !== name.toLowerCase()) continue;
      const text = cells[1]?.textContent?.trim() ?? '';
      if (code === 'DC' && Date.now() >= Date.parse('2027-10-01')) rate = text.match(/(\d+(?:\.\d+)?)\s*%\s*As of October 1, 2027/i)?.[1];
      else rate = text.match(/^(\d+(?:\.\d+)?)\s*%/)?.[1];
      break;
    }
  }
  if (rate === undefined) throw new Error('State rate could not be verified');
  return { source, rates: stateRate(code, name, Number(rate)) };
}
