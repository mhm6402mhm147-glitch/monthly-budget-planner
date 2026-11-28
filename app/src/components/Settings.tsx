import type { Page } from '../types';
import { ProfileSettings } from './Profiles';
import { useState } from 'react';
import { refreshRates, useExchangeRate } from '../state/exchangeRates';
import { currencies, isCurrency } from '../utils/currency';
import { isLanguage, languages } from '../i18n/translations';
import { planner, usePlanner } from '../state/store';
import { Heading, Modal, Panel, useUI } from './ui';

export function Settings({ onReset, onCorrect }: { onReset: () => void; onCorrect: (page: Page) => void }) {
  const { data } = usePlanner();
  const { t, time } = useUI();
  const { language, currency } = data.settings;
  const rate = useExchangeRate(currency);
  const currencyNames = new Intl.DisplayNames(language, { type: 'currency' });
  const [reset, setReset] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <>
      <Heading title={t('Settings')} detail={t('Set your bill alert window and manage the starter data')} />
      <div className="stack">
        <ProfileSettings />
        <Panel title={t('Review legacy amounts')}>
          <p>{t('Earlier versions could save converted USD amounts. Updates preserve those stored numbers in a USD profile. The original entry may be unavailable.')}</p>
          <p>{t('Use original statements to correct affected values using Edit. For mixed currencies, enter the corrected records in separate profiles before removing the incorrect ones.')}</p>
          <label>{t('Go to records to edit')}<select value="" onChange={e => { if (e.target.value) onCorrect(e.target.value as Page); }}>
            <option value="">{t('Choose section')}</option>
            {([['transactions','Transactions'],['subscriptions','Subscriptions'],['bills','Bills Tracker'],
              ['budgets','Remaining Budget'],['paychecks','Paycheck Planner'],['debts','Debts'],['goals','Savings Goals'],['assets','Net Worth']] as const)
              .map(([key,label]) => <option key={key} value={key}>{t(label)}</option>)}
          </select></label>
        </Panel>
        <Panel title={t('Language')}>
          <p className="sub section-note">{t('Choose the display language for the entire planner.')}</p>
          <div className="field">
            <label htmlFor="language">{t('Language')}</label>
            <select
              id="language"
              value={data.settings.language}
              onChange={(event) => {
                if (isLanguage(event.target.value)) planner.setLanguage(event.target.value);
              }}
            >
              {Object.entries(languages).map(([key, label]) => (
                <option key={key} value={key} lang={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </Panel>
        <Panel title={t('Currency')}>
          <div className="field">
            <label htmlFor="currency">{t('Profile currency')}</label>
            <select
              id="currency"
              value={currency}
              onChange={(event) => {
                if (isCurrency(event.target.value) && (event.target.value === currency || confirm(
                    'Change the currency label for this profile? Existing numbers will stay exactly the same. Create a new profile if these are different funds.'
                  ))) planner.setCurrency(event.target.value);
              }}
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {code} · {currencyNames.of(code)}
                </option>
              ))}
            </select>
          </div>
          <p className="sub section-help">
            {t('Amounts are saved exactly as entered in this profile’s currency. Exchange rates are reference only.')}
          </p>
          <p className="sub">
            <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">
              {t('Rates by ExchangeRate-API')}
            </a>
          </p>
          <div className="fx-status">
            <div role="status">
              <span className={'badge' + (rate.isLive ? '' : ' warn')}>
                {rate.busy
                  ? t('Fetching live rates…')
                  : rate.isLive && rate.quote
                    ? t('Live rates updated {time}', { time: time(rate.quote.updatedAt) })
                    : t('Offline — showing last / fixed rates')}
              </span>
              <p className="sub">{rate.rate === undefined ? t('No reference quote for this currency.') : <>1 USD = {Number(rate.rate.toPrecision(8))} {currency} · {t('Reference only')}</>}</p>
              <p className="sub">
                {rate.quote ? t('Rate source: {source}', { source: rate.quote.source }) : t('Fixed fallback rate')}
                {!rate.isLive && rate.quote
                  ? ' · ' + t('Last update: {time}', { time: time(rate.quote.updatedAt) })
                  : ''}
              </p>
              {!rate.busy && rate.online && !rate.canRefresh && (
                <p className="sub">{t('Refresh available at {time}', { time: time(rate.nextRefresh) })}</p>
              )}
            </div>
            <button className="btn" type="button" disabled={!rate.canRefresh} onClick={() => void refreshRates()}>
              {t('Refresh')}
            </button>
          </div>
        </Panel>
        <Panel title={t('Bill alerts')}>
          <p className="sub section-note">
            {t('Choose how far ahead unpaid bills appear on the dashboard. Alerts are shown inside the planner.')}
          </p>
          <form
            className="settings-form"
            key={data.settings.billLeadDays}
            onSubmit={(event) => {
              event.preventDefault();
              planner.setLeadDays(Number(new FormData(event.currentTarget).get('lead')));
              setSaved(true);
            }}
          >
            <label>
              {t('Days before due')}
              <input
                type="number"
                name="lead"
                min="1"
                max="30"
                required
                defaultValue={data.settings.billLeadDays}
                onChange={() => setSaved(false)}
              />
            </label>
            <button className="btn primary" type="submit">
              {t('Save preferences')}
            </button>
            {saved && (
              <span className="sub" role="status">
                {t('Preferences saved')}
              </span>
            )}
          </form>
        </Panel>
        <Panel title={t('Demo data')}>
          <p className="sub section-note">
            {t('Restore the original example balances, transactions, budgets, and trackers for the current month.')}
          </p>
          <button className="btn danger" onClick={() => setReset(true)}>
            {t('Create fresh demo')}
          </button>
        </Panel>
      </div>
      {reset && (
        <Modal title={t('Create a fresh demo profile?')} onClose={() => setReset(false)}>
          <p className="section-help">
            {t('The demo opens in a new USD profile.')}
          </p>
          <div className="actions modal-actions">
            <button className="btn" onClick={() => setReset(false)}>
              {t('Cancel')}
            </button>
            <button
              className="btn danger"
              onClick={() => {
                planner.reset();
                onReset();
              }}
            >
              {t('Create fresh demo')}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
