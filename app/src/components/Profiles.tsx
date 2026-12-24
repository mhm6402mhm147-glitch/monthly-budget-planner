import { BrazilTaxEstimate } from './BrazilTaxEstimate';
import { TaxEstimate } from './TaxEstimate';
import { chooseNetwork, useNetworkPolicy } from '../state/permission';
import { useState, type FormEvent } from 'react';
import { planner, usePlanner } from '../state/store';
import { countries, profileTypes, sections, uid, hex, type NewProfile, type ProfileType } from '../state/profileData';
import { CurrencyPicker, LanguagePicker } from './SearchPicker';
import { fromCsv, shareFile, toCsv } from '../state/transfer';
import { Heading, Panel, useUI } from './ui';

export const themeOptions = [
  ['Teal & Gold', '#0f4c5c', '#e9c46a', '#f4f7f6'],
  ['Dark', '#12314b', '#7dc8f4', '#111927'],
  ['Ocean Blue', '#145479', '#8ee3ef', '#edf7fb'],
  ['Forest Green', '#224638', '#e6ba6c', '#f4f6ee'],
  ['Rose & Blush', '#69354d', '#f1bfca', '#fbf3f5'],
  ['Sunset', '#764031', '#ffd17b', '#fff6ed'],
  ['System', '#0f4c5c', '#e9c46a', '#f4f7f6'],
  ['Midnight Indigo', '#26326b', '#a7baff', '#14182b'],
  ['Lavender Mist', '#53538d', '#e1c9f7', '#f8f4fc'],
  ['Electric Citrus', '#314924', '#dcf572', '#f7faee'],
  ['Slate Minimal', '#344054', '#c8d0db', '#f7f8fa'],
];

const fresh = (): NewProfile => ({ name: '', country: 'US', region: '', type: 'Personal', currency: 'USD' });
export function ProfileFields({ draft, setDraft, show }: {
  draft: NewProfile; setDraft: (draft: NewProfile) => void; show?: string;
}) {
  const { t } = useUI();
  const regionChoices = countries[draft.country]?.regions?.split(',') ?? [];
  const allowed = (label: string) => !show || show === label;
  return <>
    {allowed('name') && <label>{t('Profile name')}<input required maxLength={80} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>}
    {allowed('type') && <label>{t('Profile type')}<select aria-label={t('Profile type')} value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value as ProfileType })}>
      {profileTypes.map(kind => <option key={kind} value={kind}>{t(kind)}</option>)}</select></label>}
    {allowed('country') && <label>{t('Country')}<select aria-label={t('Country')} value={draft.country} onChange={e => setDraft({ ...draft, country: e.target.value, region: '' })}>
      {Object.entries(countries).map(([code, item]) => <option key={code} value={code}>{item.name}</option>)}</select></label>}
    {allowed('region') && <label>{t('State or province')}<input list="region-options" maxLength={80} value={draft.region} onChange={e => setDraft({ ...draft, region: e.target.value })} />
      <datalist id="region-options">{regionChoices.map(region => <option key={region} value={region} />)}</datalist></label>}
    {allowed('currency') && <CurrencyPicker value={draft.currency} onChange={currency => setDraft({ ...draft, currency })} />}
  </>;
}

export function Onboarding() {
  const { t } = useUI();
  const { workspace, data } = usePlanner();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(fresh);
  const [theme, setTheme] = useState(0);
  const fields = ['name', 'type', 'country', 'region', 'currency'];
  const labels = ['Name your profile', 'Choose a profile type', 'Choose your country',
    'Choose your state or province', 'Choose your profile currency', 'Choose your language', 'Choose your colors', 'Explore the demo'];
  function next(event: FormEvent) {
    event.preventDefault();
    if (step === labels.length - 1) {
      const demoId = workspace.active;
      planner.createProfile({ ...draft, name: draft.name.trim() });
      const [scheme, primary, accent, background] = themeOptions[theme];
      planner.updateProfile({ colors: { scheme, primary, accent, background, sections: {} } });
      planner.switchProfile(demoId);
      planner.finishSetup();
    } else setStep(step + 1);
  }
  return <main className="setup-shell"><Heading title={t('Monthly Budget Planner')} detail={t('Step') + ' ' + (step + 1) + ' / ' + labels.length} />
    <Panel title={t(labels[step])}>
      <form className="profile-form" onSubmit={next}>
        {step < fields.length && <ProfileFields show={fields[step]} draft={draft} setDraft={setDraft} />}
        {step === 5 && <LanguagePicker value={data.settings.language} onChange={planner.setLanguage} />}
        {step === 6 && <label>{t('Color scheme')}<select value={theme} onChange={e => setTheme(Number(e.target.value))}>
          {themeOptions.map(([name], i) => <option key={name} value={i}>{name}</option>)}</select></label>}
        {step === 7 && <div className="demo-overview">
          <p>Income <b>$3,550</b> · Expenses <b>$2,131</b> · Net <b>$1,419</b></p>
          <p>{t('The demo is a separate USD profile. You can return to it from the profile selector.')}</p>
        </div>}
        <div className="actions">
          {step > 0 && <button type="button" className="btn" onClick={() => setStep(step - 1)}>{t('Back')}</button>}
          <button type="submit" disabled={step === 0 && !draft.name.trim()} className="btn primary">
            {t(step === labels.length - 1 ? 'Open full demo' : 'Continue')}
          </button>
        </div>
      </form>
    </Panel>
  </main>;
}

export function ProfileSettings() {
  const { profile, workspace, data } = usePlanner();
  const { t } = useUI();
  const [draft, setDraft] = useState<NewProfile>({
    name: profile.name, type: profile.type, country: profile.country, region: profile.region, currency: data.settings.currency,
  });
  const permission = useNetworkPolicy();
  const [add, setAdd] = useState(false);
  const [message, setMessage] = useState('');
  const [section, setSection] = useState('dashboard');
  const sectionOptions = ['dashboard', 'transactions', 'settings', 'budgets', 'bills', 'paychecks', 'subscriptions',
    'debts', 'goals', 'assets', 'tax', ...sections(profile).map(item => item.id)];
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.name.trim()) return;
    if (add) planner.createProfile({ ...draft, name: draft.name.trim(), region: draft.region.trim() });
    else planner.updateProfile({ name: draft.name.trim(), country: draft.country, region: draft.region.trim(), type: draft.type });
    setAdd(false);
  }
  async function pick(file?: File) {
    if (!file) return;
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) {
        setMessage('Imported profiles: ' + planner.importWorkspace(text));
      } else {
        const rows = fromCsv(text, data.settings.currency);
        planner.importTransactions(rows);
        setMessage('Imported transactions: ' + rows.length);
      }
    } catch (error) { setMessage(String(error)); }
  }
  return <>
    <Panel title={t('Profiles')}>
      <label>{t('Active profile')}<select value={profile.id} onChange={e => planner.switchProfile(e.target.value)}>
        {workspace.profiles.map(p => <option key={p.id} value={p.id}>{p.name} · {p.data.settings.currency}</option>)}
      </select></label>
      <button className="btn" onClick={() => {
        setAdd(!add);
        setDraft(add ? { name: profile.name, type: profile.type, country: profile.country, region: profile.region, currency: data.settings.currency } : fresh());
      }}>{t(add ? 'Cancel' : 'Create profile')}</button>
      <form className="profile-form" onSubmit={submit}>
        {add ? <ProfileFields draft={draft} setDraft={setDraft} /> : ['name', 'type', 'country', 'region'].map(show =>
          <ProfileFields key={show} show={show} draft={draft} setDraft={setDraft} />)}
        <button className="btn primary" type="submit">{t(add ? 'Create profile' : 'Save profile')}</button>
      </form>
    </Panel>
    <Panel title={t('Permissions')}>
      <label><input type="checkbox" checked={permission === 'allow'} onChange={e => chooseNetwork(e.target.checked)} /> {t('Allow network access for public rate refresh')}</label>
    </Panel>
    <Panel title={t('Files')}>
      <div className="actions">
        <button className="btn" onClick={() => confirm(t('Allow the app to open the system save or share picker for this export?')) && void shareFile('budget-planner.json', planner.exportWorkspace(), 'application/json').catch(e => setMessage(String(e)))}>Export JSON</button>
        <button className="btn" onClick={() => confirm(t('Allow the app to open the system save or share picker for this export?')) && void shareFile('transactions.csv', toCsv(data.transactions, data.settings.currency), 'text/csv').catch(e => setMessage(String(e)))}>Export CSV</button>
      </div>
      <label>{t('Import JSON or CSV')}<input type="file" onClick={e => { if (!confirm(t('Allow access to the file you choose for import?'))) e.preventDefault(); }} accept=".json,.csv,application/json,text/csv" onChange={e => {
        const file = e.target.files?.[0]; e.target.value = ''; void pick(file);
      }} /></label>
      {message && <p role="status">{message}</p>}
    </Panel>
    <Panel title={t('Color scheme')}>
      <label>{t('Preset colors')}<select value="" onChange={e => {
        const choice = themeOptions[Number(e.target.value)];
        if (choice) planner.updateProfile({ colors: { ...profile.colors, scheme: choice[0], primary: choice[1], accent: choice[2], background: choice[3] } });
      }}><option value="" disabled>{t('Choose colors')}</option>{themeOptions.map(([name], i) => <option key={name} value={i}>{name}</option>)}</select></label>
      <div className="profile-colors">{(['primary', 'accent', 'background'] as const).map(key =>
        <label key={key}>{t(key)}<input type="color" value={profile.colors[key]} onChange={e => planner.updateProfile({ colors: { ...profile.colors, scheme: 'Custom', [key]: e.target.value } })} /></label>)}</div>
      <label>{t('Customize a section')}<select value={section} onChange={e => setSection(e.target.value)}>
        {sectionOptions.map(id => <option key={id}>{id}</option>)}</select></label>
      <input aria-label={t('Section color')} type="color" value={profile.colors.sections[section] ?? profile.colors.primary} onChange={e => {
        if (hex(e.target.value)) planner.updateProfile({ colors: { ...profile.colors, sections: { ...profile.colors.sections, [section]: e.target.value } } });
      }} />
    </Panel>
  </>;
}

export function PresetSection({ sectionId, rates, requiresSelection }: { sectionId: string; rates?: { label: string; rate: number }[]; requiresSelection?: boolean }) {
  const { profile, data } = usePlanner();
  const { t, money, moneyInput } = useUI();
  const list = sections(profile);
  const section = list.find(item => item.id === sectionId);
  const [editing, setEditing] = useState('');
  const [message, setMessage] = useState('');
  if (!section) return <Heading title={t('Select a preset section')} />;
  const rows = profile.records[section.id] ?? [];
  const item = rows.find(row => row.id === editing);
  const update = (next: typeof rows) => planner.savePreset(section.id, next);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    const amount = Math.round(Number(text('amount')) * 100);
    if (!text('title') || !Number.isSafeInteger(amount) || amount < 0) { setMessage('Enter a name and a valid amount.'); return; }
    const row = { id: item?.id ?? uid(), title: text('title'), date: text('date'), amount, status: text('status'), notes: text('notes') };
    update(item ? rows.map(old => old.id === item.id ? row : old) : [...rows, row]);
    setEditing('');
    setMessage('');
    event.currentTarget.reset();
  }
  return <>
    <Heading title={t(section.label)} detail={t(section.group) + ' · ' + (countries[profile.country]?.name ?? profile.country) + (profile.region ? ' · ' + profile.region : '')} />
    {!!rates?.length && <Panel title={t('Estimate consumption tax')}>{profile.country === 'BR' ? <BrazilTaxEstimate key={profile.id + '/' + profile.region} region={profile.region} /> : <TaxEstimate rates={rates} requiresSelection={requiresSelection} />}</Panel>}
    <Panel title={t('Records')}>
      <p>{t('Total')} <b>{money(rows.reduce((sum, row) => sum + row.amount, 0))}</b></p>
      {rows.map(row => <article className="preset-row" key={row.id}>
        <div><strong>{row.title}</strong><p>{row.date} · {t(row.status)} · {money(row.amount)}</p>{row.notes && <p>{row.notes}</p>}</div>
        <button className="btn" onClick={() => setEditing(row.id)}>{t('Edit')}</button>
        <button className="btn" onClick={() => { if (confirm(t('Delete this record?'))) update(rows.filter(r => r.id !== row.id)); }}>{t('Delete')}</button>
      </article>)}
      <form key={editing} className="profile-form" onSubmit={save}>
        <label>{t('Name')}<input name="title" defaultValue={item?.title} required /></label>
        <label>{t('Date')}<input name="date" type="date" defaultValue={item?.date ?? data.month + '-01'} required /></label>
        <label>{t('Amount')}<input name="amount" type="number" step="0.01" min="0" max="1000000000" defaultValue={moneyInput(item?.amount ?? 0)} required /></label>
        <label>{t('Status')}<select name="status" defaultValue={item?.status ?? 'Planned'}>{['Planned', 'In progress', 'Completed'].map(value => <option key={value} value={value}>{t(value)}</option>)}</select></label>
        <label>{t('Notes')}<textarea name="notes" defaultValue={item?.notes} /></label>
        <button className="btn primary" type="submit">{t(item ? 'Save' : 'Add record')}</button>
        {item && <button className="btn" type="button" onClick={() => setEditing('')}>{t('Cancel')}</button>}
        {message && <p role="alert">{t(message)}</p>}
      </form>
    </Panel>
  </>;
}
