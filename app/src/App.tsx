import { BrazilTaxEstimate } from './components/BrazilTaxEstimate';
import { TaxEstimate } from './components/TaxEstimate';
import { chooseNetwork, useNetworkPolicy } from './state/permission';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Page } from './types';
import { useExchangeRateLifecycle } from './state/exchangeRates';
import { isRTL } from './i18n/translations';
import { planner, usePlanner } from './state/store';
import { Dashboard } from './components/Dashboard';
import { Transactions } from './components/Transactions';
import { CategoryBudgets } from './components/CategoryBudgets';
import { BillsTracker } from './components/BillsTracker';
import { PaycheckPlanner } from './components/PaycheckPlanner';
import { Subscriptions } from './components/Subscriptions';
import { DebtPayoff } from './components/DebtPayoff';
import { SavingsGoals } from './components/SavingsGoals';
import { NetWorth } from './components/NetWorth';
import { Analytics } from './components/Analytics';
import { Settings } from './components/Settings';
import { useUI, Panel } from './components/ui';
import { Onboarding, PresetSection } from './components/Profiles';
import { countries, sections } from './state/profileData';
import { useTax } from './state/taxes';

const primary: Array<[Page, string, string]> = [
  ['dashboard', 'Dashboard', 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  ['transactions', 'Transactions', 'M4 7h16l-4-4 M20 17H4l4 4'],
  ['settings', 'Settings', 'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6'],
  ['budgets', 'Remaining Budget', 'M3 6h17v13H3z M3 6l14-3v3 M20 10h2v5h-6v-5z'],
];
const secondary: Array<[Page, string, string]> = [
  ['bills', 'Bills Tracker', '▣'],
  ['paychecks', 'Paycheck Planner', '↗'],
  ['subscriptions', 'Subscriptions', '↻'],
  ['debts', 'Debt Payoff', '↓'],
  ['goals', 'Savings Goals', '◇'],
  ['assets', 'Net Worth', '◒'],
  ['analytics', 'Analytics', '◔'],
];

export default function App() {
  useExchangeRateLifecycle();
  const permission = useNetworkPolicy();
  const { data, status, profile, workspace } = usePlanner();
  const tax = useTax(profile.country, profile.region);
  const presets = sections(profile);
  const { t } = useUI();
  const [route, setRoute] = useState<{ page: Page | 'presets' | 'tax'; addTransaction: boolean }>({
    page: 'dashboard',
    addTransaction: false,
  });
  const [preset, setPreset] = useState('');
  const menu = useRef<HTMLDetailsElement>(null);
  const main = useRef<HTMLElement>(null);
  const { page } = route;

  useEffect(() => {
    document.documentElement.lang = data.settings.language;
    document.documentElement.dir = isRTL(data.settings.language) ? 'rtl' : 'ltr';
    document.title = t('Monthly Budget Planner');
  }, [data.settings.language, t]);

  useEffect(() => {
    const handlePointer = (event: PointerEvent) => {
      if (menu.current && event.target instanceof Node && !menu.current.contains(event.target))
        menu.current.open = false;
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && menu.current?.open) {
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  function navigate(page: Page | 'presets' | 'tax', addTransaction = false) {
    if (menu.current) menu.current.open = false;
    if (!addTransaction) main.current?.focus({ preventScroll: true });
    setRoute({ page, addTransaction });
    window.scrollTo(0, 0);
  }

  const [prefersDark, setPrefersDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    const changed = (event: MediaQueryListEvent) => setPrefersDark(event.matches);
    preference.addEventListener('change', changed);
    return () => preference.removeEventListener('change', changed);
  }, []);
  const dark = ['Dark', 'Midnight Indigo'].includes(profile.colors.scheme ?? '') || (profile.colors.scheme === 'System' && prefersDark);
  const tint = profile.colors.sections[page === 'presets' ? preset : page] ?? profile.colors.primary;
  const css = { '--teal': tint, '--gold': profile.colors.accent, '--paper': dark && profile.colors.scheme === 'System' ? '#111927' : profile.colors.background } as CSSProperties;
  if (!workspace.onboarded) return <Onboarding />;
  if (permission === 'ask') return <main className="setup-shell"><Panel title={t('Permission to refresh rates')}>
    <p>{t('Allow this app to fetch public tax and exchange-rate references over the network? These requests do not send your financial records.')}</p>
    <button className="btn primary" onClick={() => chooseNetwork(true)}>{t('Allow rate refresh')}</button>
    <button className="btn" onClick={() => chooseNetwork(false)}>{t('Keep rates offline')}</button>
  </Panel></main>;
  const law = countries[profile.country];
  const pages = {
    presets: <PresetSection sectionId={preset} requiresSelection={tax.result?.requiresSelection} rates={presets.some(row => row.id === preset && row.group !== 'Previous presets') &&
      /^(tax|regional)\//.test(preset) ? tax.result?.rates : undefined} />,
    tax: <Panel title={t('Tax references')}>
      <p>{law?.name} {profile.region && '· ' + profile.region}</p>
      {law && <a href={law.url} target="_blank" rel="noreferrer">{law.authority}</a>}
      <p role="status">{t(profile.country === 'BR' ? '2026 published tax snapshot' : tax.status === 'checking' ? 'Checking published rates…' : tax.status === 'live' ? (profile.country === 'IN' ? 'Published IGST schedule · check amendments' : 'Live rates') :
        tax.status === 'snapshot' ? 'Published reference · live check unavailable' : tax.result ? 'Showing cached rates' : 'Automatic rates unavailable for this jurisdiction.')}</p>
      {profile.country === 'BR' ? <BrazilTaxEstimate key={profile.id + '/' + profile.region} region={profile.region} /> : tax.result && <><TaxEstimate key={profile.country + '/' + profile.region} rates={tax.result.rates} requiresSelection={tax.result.requiresSelection} />{!tax.result.requiresSelection && <ul>{tax.result.rates.map(rate => <li key={rate.label}>{rate.label}: {rate.rate}%</li>)}</ul>}
        <p><a href={tax.result.source} target="_blank" rel="noreferrer">{t('Source')}</a> · {tax.result.effective}{tax.result.updated ? ' · ' + new Date(tax.result.updated).toLocaleString(data.settings.language) : ''}</p></>}
      <p>{t('Consumption tax estimate. Check eligibility and effective dates with the relevant authority.')}</p>
    </Panel>,
    dashboard: <Dashboard navigate={navigate} />,
    transactions: <Transactions openNew={route.addTransaction} />,
    settings: <Settings onReset={() => navigate('dashboard')} onCorrect={navigate} />,
    budgets: <CategoryBudgets />,
    bills: <BillsTracker />,
    paychecks: <PaycheckPlanner />,
    subscriptions: <Subscriptions />,
    debts: <DebtPayoff />,
    goals: <SavingsGoals />,
    assets: <NetWorth />,
    analytics: <Analytics />,
  };

  return (
    <div className={'profile-shell' + (dark ? ' profile-dark' : '')} style={css}>
      <header className="topbar">
        <div className="top-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              B
            </span>
            <strong>{t('Monthly Budget Planner')}</strong>
          </div>
          <details id="sections-menu" ref={menu}>
            <summary className="btn" id="more-menu" aria-controls="more-nav">
              <span aria-hidden="true">☰</span>
              {t('More sections')}
              <span aria-hidden="true">⌄</span>
            </summary>
            <nav className="more-nav" id="more-nav" aria-label={t('More sections')}>
              {secondary.map(([id, label, icon]) => (
                <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
                  <span className="nav-icon" aria-hidden="true">
                    {icon}
                  </span>
                  <span>{t(label)}</span>
                </button>
              ))}
              <button onClick={() => navigate('tax')}>{t('Tax references')}</button>
              {presets.map(item => <button key={item.id} onClick={() => { setPreset(item.id); navigate('presets'); }}>
                {t(item.label)} <small>{t(item.group)}</small>
              </button>)}
            </nav>
          </details>
        </div>
      </header>
      <main ref={main} tabIndex={-1}>
        <label className="profile-switch">{t('Active profile')}<select value={profile.id} onChange={e => { planner.switchProfile(e.target.value); navigate('dashboard'); }}>
          {workspace.profiles.map(p => <option key={p.id} value={p.id}>{p.name} · {p.data.settings.currency}</option>)}
        </select></label>
        <div className="month-bar">
          <div id="storage" className="status" role="status">
            {t(status)} <span className="currency-chip">{data.settings.currency}</span>
          </div>
          <label>
            {t('Budget month')}
            <input
              type="month"
              min="1000-01"
              max="9999-12"
              required
              value={data.month}
              onChange={(event) => planner.setMonth(event.target.value)}
            />
          </label>
        </div>
        {window.location.protocol === 'file:' && (
          <p className="sub" role="status">{t('Opened as a file: data is saved in this browser for this file location. Moving or renaming the file, or switching browser, starts fresh — export JSON/CSV as backup.')}</p>
        )}
        <section aria-label={t('Planner content')} key={[profile.id, page, preset, String(route.addTransaction)].join(':')}>
          {pages[page]}
        </section>
      </main>
      <footer className="bottom-bar">
        <nav aria-label={t('Planner sections')}>
          {primary.map(([id, label, path]) => (
            <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={path} />
              </svg>
              <span>{t(label)}</span>
            </button>
          ))}
        </nav>
      </footer>
    </div>
  );
}
