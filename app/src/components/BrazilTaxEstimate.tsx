import { useState } from 'react';
import coverage from '../data/taxCoverage.json';
import { useUI } from './ui';

const snapshot = coverage.brazil2026;
type Regime = keyof typeof snapshot.federal;
type BrazilState = { name: string; abbreviation: string; icmsBps: number; note?: string };
const states = snapshot.states as BrazilState[];

function normalizeState(value: string): string {
  const key = value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  return key.replace(/\s+state$/, '');
}

function matchState(region: string): BrazilState | undefined {
  const key = normalizeState(region);
  if (!key) return;
  return states.find(state => normalizeState(state.name) === key || state.abbreviation.toLowerCase() === key);
}

const saoPauloState = states.find(state => state.abbreviation === 'SP')!;

function numberInHundredths(value: string, max: number): number | undefined {
  if (!value.trim() || !/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return;
  const amount = Math.round(Number(value) * 100);
  if (Number.isSafeInteger(amount) && amount <= max) return amount;
}
const amountAt = (base: number, bps: number) => Number((BigInt(base) * BigInt(bps) + 5000n) / 10000n);

export function BrazilTaxEstimate({ region }: { region: string }) {
  const { t, money } = useUI();
  const profileRegion = region.trim();
  const key = profileRegion.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const defaultState = matchState(profileRegion) ?? saoPauloState;
  const saoPaulo = !key || snapshot.aliases.includes(key);
  const [stateAbbr, setStateAbbr] = useState(defaultState.abbreviation);
  const selectedState = states.find(state => state.abbreviation === stateAbbr) ?? saoPauloState;
  const [priceText, setPrice] = useState('');
  const [supply, setSupply] = useState('goods');
  const [icmsText, setIcms] = useState(String(defaultState.icmsBps / 100));
  const [issText, setIss] = useState('');
  const [regime, setRegime] = useState<Regime>('noncumulative');
  const [ipiBaseText, setIpiBase] = useState('');
  const [ipiRateText, setIpiRate] = useState('');
  const maxAmount = 100_000_000_000;
  const goods = supply === 'goods';
  const price = numberInHundredths(priceText, maxAmount);
  const localRate = numberInHundredths(goods ? icmsText : issText, goods ? 10000 : snapshot.issBps[1]);
  const hasIpi = goods && !!(ipiBaseText.trim() || ipiRateText.trim());
  const ipiBase = hasIpi ? numberInHundredths(ipiBaseText, maxAmount) : 0;
  const ipiRate = hasIpi ? numberInHundredths(ipiRateText, 100000) : 0;
  const local = price !== undefined && localRate !== undefined ? amountAt(price, localRate) : undefined;
  const ipi = ipiBase === undefined || ipiRate === undefined ? undefined : amountAt(ipiBase, ipiRate);
  const { pisBps, cofinsBps } = snapshot.federal[regime];
  const federalBase = price === undefined || local === undefined || ipi === undefined ? undefined : price - local - ipi;
  const pis = federalBase !== undefined && federalBase >= 0 ? amountAt(federalBase, pisBps) : 0;
  const cofins = federalBase !== undefined && federalBase >= 0 ? amountAt(federalBase, cofinsBps) : 0;
  const valid = price !== undefined && local !== undefined && ipi !== undefined && federalBase !== undefined
    && federalBase >= 0 && pis + cofins <= federalBase;

  return <div>
    <p>{t('2026 estimate on a tax-inclusive purchase price. Enter the price paid or shown on the invoice.')}</p>
    <div className="profile-form">
      <label>{t('Purchase price including tax')}<input type="number" min="0" step="0.01" value={priceText}
        onChange={event => setPrice(event.target.value)} /></label>
      <label>{t('Supply type')}<select value={supply} onChange={event => setSupply(event.target.value)}>
        <option value="goods">{t('Goods or ICMS-taxed supply')}</option>
        <option value="services">{t('Municipal ISS service')}</option>
      </select></label>
      {goods && <label>{t('State')}<select value={stateAbbr} onChange={event => {
        const next = states.find(state => state.abbreviation === event.target.value) ?? saoPauloState;
        setStateAbbr(next.abbreviation);
        setIcms(String(next.icmsBps / 100));
      }}>
        {states.map(state => <option key={state.abbreviation} value={state.abbreviation}>
          {state.name} · {state.icmsBps / 100}%
        </option>)}
      </select></label>}
      {goods ? <label>{t('Applicable ICMS rate (%)')}<input type="number" min="0" max="100" step="0.01"
        value={icmsText} onChange={event => setIcms(event.target.value)} /></label> :
        <label>{t('Applicable municipal ISS rate (%)')}<input type="number" min="0" max={snapshot.issBps[1] / 100}
          step="0.01" value={issText} onChange={event => setIss(event.target.value)} /></label>}
      <label>{t('PIS/COFINS regime')}<select value={regime} onChange={event => setRegime(event.target.value as Regime)}>
        <option value="noncumulative">{t('Non-cumulative')} · 1.65% / 7.60%</option>
        <option value="cumulative">{t('Cumulative')} · 0.65% / 3.00%</option>
        <option value="excluded">{t('Exclude from this estimate')}</option>
      </select></label>
      {goods && <>
        <label>{t('IPI taxable base (optional)')}<input type="number" min="0" step="0.01"
          value={ipiBaseText} onChange={event => setIpiBase(event.target.value)} /></label>
        <label>{t('IPI product rate from TIPI (%)')}<input type="number" min="0" step="0.01"
          value={ipiRateText} onChange={event => setIpiRate(event.target.value)} /></label>
      </>}
      <p className="sub">
        {goods ? (saoPaulo && selectedState.abbreviation === 'SP' ? (profileRegion ? t('São Paulo general internal ICMS rate is preset at 18%.') :
          t('São Paulo is the example when no state is selected. Its general internal ICMS rate is 18%.')) :
          t(`${selectedState.name} general internal ICMS rate is preset at ${selectedState.icmsBps / 100}%.`)) :
          t('Municipal ISS generally ranges from 2% to 5%. Enter the rate applicable to the service.')}
        {goods && selectedState.note ? ' ' + t(selectedState.note) : ''}
        {' '}{goods && t('Enter IPI only if separately charged and already included in the purchase price.')}
      </p>
      {valid ? <>
        <p role="status">{t('Estimated tax')}: <strong>{money(local! + ipi! + pis + cofins)}</strong>
          {' · '}{t('Total including tax')}: <strong>{money(price!)}</strong></p>
        <p>{goods ? 'ICMS' : 'ISS'} {money(local!)} · PIS {money(pis)} · COFINS {money(cofins)}
          {goods && hasIpi && <> · IPI {money(ipi!)}</>}</p>
      </> : priceText && <p role="status">{t('Enter an applicable rate and valid amounts to see the estimate.')}</p>}
    </div>
    <p className="sub">{t('The model excludes ICMS or ISS and separately charged IPI from the PIS/COFINS base. Credits, exemptions, special regimes and local surcharges can change the result.')}</p>
    <p className="sub">{t('2026 CBS (0.9%) and IBS (0.1%) are reform test rates and are excluded from the estimate.')}</p>
    <details>
      <summary>{t('Official sources')} · {snapshot.checked}</summary>
      <ul>{snapshot.references.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></li>)}</ul>
    </details>
  </div>;
}
