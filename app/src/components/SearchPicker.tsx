import { useRef, useState } from 'react';
import { usePlanner } from '../state/store';
import { languages, type Language } from '../i18n/translations';
import { currencies, type Currency } from '../utils/currency';
import countries from '../data/currencyCountries.json';
import { Modal, useUI } from './ui';

const normalize = (text: string) =>
  text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();

function SearchPicker<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string; terms: string }[];
  onChange(value: T): void;
}) {
  const { t } = useUI();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const needle = normalize(query);
  const matches = options.filter(option => normalize(option.terms).includes(needle));
  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  return <div className="field">
    <span>{label}</span>
    <button className="btn picker-trigger" type="button" ref={trigger} aria-haspopup="dialog" aria-expanded={open}
      aria-label={label + ': ' + (options.find(option => option.value === value)?.label ?? value)}
      onClick={() => { setQuery(''); setOpen(true); }}>
      <span dir="auto">{options.find(option => option.value === value)?.label ?? value}</span>
      <span aria-hidden="true">▾</span>
    </button>
    {open && (
      <Modal title={label} onClose={close}>
        <div className="field">
          <label>{t('Search')}<input type="search" value={query} autoFocus onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} onChange={event => setQuery(event.target.value)} /></label>
        </div>
        <ul className="picker-results">
          {matches.map(option => <li key={option.value}>
            <button type="button" className="btn picker-option" dir="auto" aria-pressed={option.value === value}
              onClick={() => { close(); onChange(option.value); }}>
              {option.label}
            </button>
          </li>)}
        </ul>
        {!matches.length && <p role="status">{t('No results')}</p>}
        <button type="button" className="btn" onClick={close}>{t('Cancel')}</button>
      </Modal>
    )}
  </div>;
}

export function LanguagePicker({ value, onChange }: { value: Language; onChange(value: Language): void }) {
  const { t } = useUI();
  const english = new Intl.DisplayNames('en', { type: 'language' });
  const options = (Object.entries(languages) as [Language, string][]).map(([code, name]) => ({
    value: code, label: name, terms: [name, english.of(code), code].join(' '),
  }));
  return <SearchPicker label={t('Language')} value={value} options={options} onChange={onChange} />;
}

export function CurrencyPicker({ value, onChange }: { value: Currency; onChange(value: Currency): void }) {
  const { t } = useUI();
  const { data: { settings: { language } } } = usePlanner();
  const local = new Intl.DisplayNames(language, { type: 'currency' });
  const english = new Intl.DisplayNames('en', { type: 'currency' });
  const options = currencies.map(code => ({
    value: code, label: code + ' · ' + local.of(code),
    terms: [code, local.of(code), english.of(code), countries[code]].join(' '),
  }));
  return <SearchPicker label={t('Profile currency')} value={value} options={options} onChange={onChange} />;
}
