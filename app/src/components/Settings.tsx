import { useStore } from '../state/store'
import { useRates } from '../state/rates'
import { LANGS, RTL_LANGS, t } from '../i18n/translations'
import { CURRENCIES } from '../data/currencies'
import { formatMoney } from '../utils/format'
import { downloadCsv } from '../utils/exportCsv'
import { netAmount, totalIncome } from '../utils/calculations'
import type { Language } from '../types'

export default function Settings() {
  const { state, dispatch } = useStore()
  const lang = state.settings.language
  const rates = useRates()
  const ratesTime = rates.updatedAt
    ? rates.updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null
  // Cached rates older than an hour, or no live rates at all, count as offline.
  const ratesStale =
    !rates.updatedAt || Date.now() - rates.updatedAt.getTime() > 60 * 60 * 1000
  const ratesOffline = rates.source === 'fixed' || ratesStale

  function setLanguage(code: Language) {
    dispatch({ type: 'SET_LANGUAGE', language: code })
    document.documentElement.lang = code
    document.documentElement.dir = RTL_LANGS.has(code) ? 'rtl' : 'ltr'
  }

  return (
    <div>
      <h2 className="page-title">{t(lang, 'settings')}</h2>
      <div className="card">
        <h3>{t(lang, 'language')}</h3>
        <div className="lang-grid">
          {LANGS.map((l) => (
            <button
              key={l.code}
              className={state.settings.language === l.code ? 'active' : ''}
              onClick={() => setLanguage(l.code)}
            >
              {l.native}
            </button>
          ))}
        </div>
        <p className="muted">One click changes the whole app.</p>
      </div>
      <div className="card">
        <h3>{t(lang, 'displayCurrency')}</h3>
        <div className="lang-grid">
          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              className={state.settings.currency === c.code ? 'active' : ''}
              onClick={() => dispatch({ type: 'SET_CURRENCY', currency: c.code })}
              title={c.label}
            >
              {c.code}
            </button>
          ))}
        </div>
        <p className="muted">
          {t(lang, 'net')}: {formatMoney(netAmount(state.transactions), state.settings.currency)} · {t(lang, 'income')}: {formatMoney(totalIncome(state.transactions), state.settings.currency)}
          <br />
          {rates.loading ? (
            <span>{t(lang, 'fetchingRates')}</span>
          ) : ratesOffline ? (
            <span>⚠ {t(lang, 'offlineRates')} · {t(lang, 'fixedFallbackRate')}</span>
          ) : (
            <span>● {t(lang, 'liveRates')}{ratesTime ? ` ${ratesTime}` : ''}</span>
          )}
          <br />
          {t(lang, 'rateSource')}: {rates.source === 'fixed' ? t(lang, 'fixedFallbackRate') : 'open.er-api.com / Frankfurter'}
          {ratesTime ? ` · ${t(lang, 'lastUpdate')}: ${ratesTime}` : ''}
          <br />
          {t(lang, 'amountsSavedUsd')}
        </p>
        <button onClick={() => void rates.refresh()} disabled={rates.loading}>
          {rates.loading ? '…' : `↻ ${t(lang, 'refresh')}`}
        </button>
      </div>
      <div className="card">
        <h3>{t(lang, 'billAlertWindow')}</h3>
        <div className="row">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              className={state.settings.billAlertDays === d ? 'active' : ''}
              onClick={() => dispatch({ type: 'SET_BILL_ALERT_DAYS', days: d })}
            >
              {d} {t(lang, 'days')}
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        <h3>{t(lang, 'exportCsv')}</h3>
        <p className="muted">
          Downloads transactions.csv — date, amount_usd, currency, exchange_rate, category, payment_method, type, description — ready to load in Pandas (see data-science/).
        </p>
        <button className="primary" onClick={() => downloadCsv(state)}>
          ⬇ {t(lang, 'exportCsv')}
        </button>
      </div>
      <div className="card">
        <h3>{t(lang, 'resetDemo')}</h3>
        <button
          className="gold"
          onClick={() => {
            if (window.confirm(t(lang, 'confirmReset'))) dispatch({ type: 'RESET_DEMO' })
          }}
        >
          {t(lang, 'resetDemo')}
        </button>{' '}
        <button
          className="danger"
          onClick={() => {
            if (window.confirm(t(lang, 'confirmClear'))) dispatch({ type: 'CLEAR_ALL' })
          }}
        >
          {t(lang, 'clearAll')}
        </button>
      </div>
    </div>
  )
}
