import { useRef, useState } from 'react'
import { useStore } from '../state/store'
import { useRates } from '../state/rates'
import { LANGS, RTL_LANGS, t } from '../i18n/translations'
import { CURRENCIES, hasRate } from '../data/currencies'
import { COLOR_SCHEMES } from '../data/colorSchemes'
import { formatMoney } from '../utils/format'
import { downloadCsv } from '../utils/exportCsv'
import { downloadBackup, parseBackup } from '../utils/backup'
import { inMonth, netAmount, totalIncome } from '../utils/calculations'
import type { Language } from '../types'

export default function Settings() {
  const { state, dispatch } = useStore()
  const lang = state.settings.language
  const rates = useRates()
  const [backupMsg, setBackupMsg] = useState('')
  const [backupIsError, setBackupIsError] = useState(false)
  const [currencyQuery, setCurrencyQuery] = useState('')
  const fileRef = useRef<HTMLInputElement | null>(null)
  // With two years of history, the totals here are for the budget
  // month — the all-time sum would mix 24 months together.
  const monthTx = inMonth(state.transactions, state.month)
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

  async function onImportFile(file: File | undefined) {
    if (!file) return
    setBackupMsg('')
    let text: string
    try {
      text = await file.text()
    } catch {
      setBackupIsError(true)
      setBackupMsg(t(lang, 'backupInvalid'))
      return
    }
    const result = parseBackup(text)
    if (!result.ok) {
      // Rejected: current data is left completely untouched.
      setBackupIsError(true)
      setBackupMsg(`${t(lang, 'backupInvalid')} (${result.error})`)
      return
    }
    dispatch({ type: 'RESTORE_STATE', state: result.state })
    setBackupIsError(false)
    setBackupMsg(t(lang, 'backupImported'))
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
        <input
          type="search"
          value={currencyQuery}
          onChange={(e) => setCurrencyQuery(e.target.value)}
          placeholder={t(lang, 'searchCurrencies')}
          aria-label={t(lang, 'searchCurrencies')}
          style={{ width: '100%', marginBottom: 8 }}
        />
        <div className="lang-grid">
          {CURRENCIES.filter((c) => {
            const q = currencyQuery.trim().toLowerCase()
            if (!q) return true
            return c.code.toLowerCase().includes(q) || c.label.toLowerCase().includes(q)
          }).map((c) => (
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
        {CURRENCIES.filter((c) => {
          const q = currencyQuery.trim().toLowerCase()
          return q && !c.code.toLowerCase().includes(q) && !c.label.toLowerCase().includes(q)
        }).length === CURRENCIES.length && (
          <p className="muted">{t(lang, 'noCurrencyMatch')}</p>
        )}
        {!hasRate(state.settings.currency) && (
          <p className="muted">⚠ {t(lang, 'rateUnavailableUsd')}</p>
        )}
        <p className="muted">
          {t(lang, 'net')}: {formatMoney(netAmount(monthTx), state.settings.currency)} · {t(lang, 'income')}: {formatMoney(totalIncome(monthTx), state.settings.currency)}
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
        <h3>{t(lang, 'colorScheme')}</h3>
        <div className="lang-grid">
          {COLOR_SCHEMES.map((s) => (
            <button
              key={s.id}
              className={state.settings.colorScheme === s.id ? 'active' : ''}
              onClick={() => dispatch({ type: 'SET_COLOR_SCHEME', scheme: s.id })}
              title={s.label}
            >
              <span
                aria-hidden
                style={{
                  display: 'inline-block',
                  width: 12,
                  height: 12,
                  borderRadius: 3,
                  background: s.swatches[0],
                  marginRight: 4,
                  verticalAlign: '-1px',
                }}
              />
              <span
                aria-hidden
                style={{
                  display: 'inline-block',
                  width: 12,
                  height: 12,
                  borderRadius: 3,
                  background: s.swatches[1],
                  marginRight: 6,
                  verticalAlign: '-1px',
                }}
              />
              {s.label}
            </button>
          ))}
        </div>
        <p className="muted">One click changes the whole app.</p>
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
        <h3>{t(lang, 'backup')}</h3>
        <p className="muted">
          {t(lang, 'backupNote')}
        </p>
        <div className="row full">
          <button
            className="primary"
            onClick={() => {
              downloadBackup(state)
              setBackupIsError(false)
              setBackupMsg(t(lang, 'backupExported'))
            }}
          >
            ⬇ {t(lang, 'exportBackup')}
          </button>{' '}
          <button onClick={() => fileRef.current?.click()}>
            ⬆ {t(lang, 'importBackup')}
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            void onImportFile(e.target.files?.[0])
            // Allow importing the same file twice in a row.
            e.target.value = ''
          }}
        />
        {backupMsg && (
          <p className={backupIsError ? 'danger-text' : 'muted'}>{backupMsg}</p>
        )}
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
