import { useRef, useState } from 'react'
import { useStore } from '../state/store'
import { useRates } from '../state/rates'
import { LANGS, RTL_LANGS, t } from '../i18n/translations'
import { CURRENCIES, hasRate } from '../data/currencies'
import { COLOR_SCHEMES, type ColorScheme } from '../data/colorSchemes'
import { FONT_CHOICES, type FontChoice } from '../data/fonts'
import { PRESETS, presetKind } from '../data/presets'
import { formatMoney } from '../utils/format'
import { downloadCsv } from '../utils/exportCsv'
import { downloadBackup, parseBackup } from '../utils/backup'
import { inMonth, netAmount, totalIncome } from '../utils/calculations'
import type { Language, PresetId, ProfileKind } from '../types'
import type { CurrencyCode } from '../data/currencies'
import OptionPicker, { type PickerOption } from './OptionPicker'

const KINDS: ProfileKind[] = ['personal', 'family', 'organization', 'custom']

function kindLabelKey(kind: ProfileKind): 'kindPersonal' | 'kindFamily' | 'kindOrganization' | 'kindCustom' {
  return kind === 'personal'
    ? 'kindPersonal'
    : kind === 'family'
      ? 'kindFamily'
      : kind === 'organization'
        ? 'kindOrganization'
        : 'kindCustom'
}

type PickerKind =
  | 'language'
  | 'currency'
  | 'scheme'
  | 'font'
  | 'billAlert'
  | 'newKind'
  | 'newPreset'
  | 'newCurrency'

/** One row that opens a popup list: label on the left, the current
 *  choice on the right. Used for every changeable setting, so
 *  nothing is a grid of buttons any more. */
function SettingRow({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button type="button" className="setting-row" onClick={onClick} aria-haspopup="dialog">
      <span>{label}</span>
      <span className="setting-value">
        {value} <span aria-hidden>▾</span>
      </span>
    </button>
  )
}

export default function Settings() {
  const { state, dispatch, model, profiles, activeProfileId } = useStore()
  const lang = state.settings.language
  const rates = useRates()
  const [backupMsg, setBackupMsg] = useState('')
  const [backupIsError, setBackupIsError] = useState(false)
  const [picker, setPicker] = useState<PickerKind | null>(null)
  const [newName, setNewName] = useState('')
  const [newKind, setNewKind] = useState<ProfileKind>('personal')
  const [newPreset, setNewPreset] = useState<PresetId>('personal')
  const [newCurrency, setNewCurrency] = useState(state.settings.currency)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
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

  function onPickPreset(preset: PresetId) {
    // A preset implies its kind; the kind stays editable afterwards.
    setNewPreset(preset)
    setNewKind(presetKind(preset))
  }

  function onCreateProfile() {
    const name = newName.trim()
    if (!name) return
    dispatch({
      type: 'CREATE_PROFILE',
      name,
      kind: newKind,
      preset: newPreset,
      currency: newCurrency,
    })
    setNewName('')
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
    dispatch({ type: 'RESTORE_MODEL', model: result.model })
    setBackupIsError(false)
    setBackupMsg(t(lang, 'backupImported'))
  }

  const currencyLabel = (code: CurrencyCode) => {
    const c = CURRENCIES.find((x) => x.code === code)
    return c ? `${c.code} — ${c.label}` : code
  }
  const schemeLabel = (id: ColorScheme) =>
    id === 'system' ? t(lang, 'system') : COLOR_SCHEMES.find((s) => s.id === id)?.label ?? id
  const fontLabel = (f: FontChoice) => (f === 'system' ? t(lang, 'system') : 'Noto Sans')

  const languageOptions: PickerOption[] = LANGS.map((l) => ({
    value: l.code,
    label: l.native,
    sub: l.label,
  }))
  const currencyOptions: PickerOption[] = CURRENCIES.map((c) => ({
    value: c.code,
    label: c.code,
    sub: c.label,
  }))
  const schemeOptions: PickerOption[] = COLOR_SCHEMES.map((s) => ({
    value: s.id,
    label: schemeLabel(s.id),
    sub: s.id === 'system' ? 'Follows your phone' : undefined,
    swatches: s.swatches,
  }))
  const fontOptions: PickerOption[] = FONT_CHOICES.map((f) => ({
    value: f,
    label: fontLabel(f),
    sub: f === 'system' ? 'Uses your phone’s font' : 'App font — works offline',
  }))
  const billAlertOptions: PickerOption[] = [7, 14, 30].map((d) => ({
    value: String(d),
    label: `${d} ${t(lang, 'days')}`,
  }))
  const kindOptions: PickerOption[] = KINDS.map((k) => ({
    value: k,
    label: t(lang, kindLabelKey(k)),
  }))
  const presetOptions: PickerOption[] = PRESETS.map((p) => ({
    value: p.id,
    label: t(lang, p.labelKey),
    sub: t(lang, p.descKey),
  }))

  return (
    <div>
      <h2 className="page-title">{t(lang, 'settings')}</h2>
      <div className="card">
        <h3>{t(lang, 'profiles')}</h3>
        <p className="muted">
          {t(lang, 'activeProfile')}: <strong>{profiles.find((p) => p.id === activeProfileId)?.name ?? ''}</strong>
        </p>
        <ul className="plain-list">
          {profiles.map((p) => (
            <li key={p.id} className="row between">
              <span>
                <strong>{p.name}</strong>
                {' · '}
                {t(lang, kindLabelKey(p.kind))}
                {' · '}
                {p.currency}
                {p.id === activeProfileId && ` · ${t(lang, 'activeProfile')}`}
              </span>
              <span className="row">
                {p.id !== activeProfileId && (
                  <button onClick={() => dispatch({ type: 'SWITCH_PROFILE', id: p.id })}>
                    {t(lang, 'switchProfile')}
                  </button>
                )}
                {renamingId === p.id ? (
                  <>
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      placeholder={t(lang, 'profileName')}
                      aria-label={t(lang, 'profileName')}
                      style={{ width: 140 }}
                    />
                    <button
                      className="primary"
                      onClick={() => {
                        const name = renameValue.trim()
                        if (name) dispatch({ type: 'RENAME_PROFILE', id: p.id, name })
                        setRenamingId(null)
                      }}
                    >
                      ✓
                    </button>
                    <button onClick={() => setRenamingId(null)}>✕</button>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      setRenamingId(p.id)
                      setRenameValue(p.name)
                    }}
                  >
                    {t(lang, 'renameProfile')}
                  </button>
                )}
                <button
                  className="danger"
                  disabled={profiles.length <= 1}
                  title={profiles.length <= 1 ? t(lang, 'cannotDeleteLastProfile') : undefined}
                  onClick={() => {
                    if (window.confirm(t(lang, 'confirmDeleteProfile'))) {
                      dispatch({ type: 'DELETE_PROFILE', id: p.id })
                    }
                  }}
                >
                  {t(lang, 'deleteProfile')}
                </button>
              </span>
            </li>
          ))}
        </ul>
        {profiles.length <= 1 && <p className="muted">{t(lang, 'cannotDeleteLastProfile')}</p>}
        <h4>{t(lang, 'newProfile')}</h4>
        <div className="row full">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t(lang, 'enterProfileName')}
            aria-label={t(lang, 'profileName')}
            style={{ flex: 1 }}
          />
        </div>
        <SettingRow
          label={t(lang, 'profileKind')}
          value={t(lang, kindLabelKey(newKind))}
          onClick={() => setPicker('newKind')}
        />
        <SettingRow
          label={t(lang, 'preset')}
          value={t(lang, PRESETS.find((p) => p.id === newPreset)?.labelKey ?? 'presetPersonal')}
          onClick={() => setPicker('newPreset')}
        />
        <SettingRow
          label={t(lang, 'displayCurrency')}
          value={currencyLabel(newCurrency)}
          onClick={() => setPicker('newCurrency')}
        />
        <p className="muted">{t(lang, PRESETS.find((p) => p.id === newPreset)?.descKey ?? 'presetPersonalDesc')}</p>
        <button className="primary" disabled={!newName.trim()} onClick={onCreateProfile}>
          + {t(lang, 'createProfile')}
        </button>
      </div>
      <div className="card">
        <h3>{t(lang, 'language')}</h3>
        <SettingRow
          label={t(lang, 'language')}
          value={LANGS.find((l) => l.code === state.settings.language)?.native ?? state.settings.language}
          onClick={() => setPicker('language')}
        />
        <p className="muted">One click changes the whole app.</p>
      </div>
      <div className="card">
        <h3>{t(lang, 'displayCurrency')}</h3>
        <SettingRow
          label={t(lang, 'displayCurrency')}
          value={currencyLabel(state.settings.currency)}
          onClick={() => setPicker('currency')}
        />
        {!hasRate(state.settings.currency) && (
          <p className="muted">⚠ {t(lang, 'rateUnavailableUsd')}</p>
        )}
        <p className="muted">{t(lang, 'currencyPerProfile')}</p>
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
        <SettingRow
          label={t(lang, 'colorScheme')}
          value={schemeLabel(state.settings.colorScheme)}
          onClick={() => setPicker('scheme')}
        />
        <p className="muted">One click changes the whole app.</p>
      </div>
      <div className="card">
        <h3>{t(lang, 'font')}</h3>
        <SettingRow
          label={t(lang, 'font')}
          value={fontLabel(state.settings.font ?? 'system')}
          onClick={() => setPicker('font')}
        />
        <p className="muted">System uses your phone’s font. Noto Sans is the app’s bundled offline font.</p>
      </div>
      <div className="card">
        <h3>{t(lang, 'billAlertWindow')}</h3>
        <SettingRow
          label={t(lang, 'billAlertWindow')}
          value={`${state.settings.billAlertDays} ${t(lang, 'days')}`}
          onClick={() => setPicker('billAlert')}
        />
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
              downloadBackup(model)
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

      {/* Popup lists — one shared component for every choice. */}
      {picker === 'language' && (
        <OptionPicker
          open
          title={t(lang, 'language')}
          options={languageOptions}
          value={state.settings.language}
          onSelect={(v) => setLanguage(v as Language)}
          onClose={() => setPicker(null)}
          searchable
          searchPlaceholder={t(lang, 'search')}
          emptyText=""
        />
      )}
      {picker === 'currency' && (
        <OptionPicker
          open
          title={t(lang, 'displayCurrency')}
          options={currencyOptions}
          value={state.settings.currency}
          onSelect={(v) => dispatch({ type: 'SET_CURRENCY', currency: v as CurrencyCode })}
          onClose={() => setPicker(null)}
          searchable
          searchPlaceholder={t(lang, 'searchCurrencies')}
          emptyText={t(lang, 'noCurrencyMatch')}
        />
      )}
      {picker === 'scheme' && (
        <OptionPicker
          open
          title={t(lang, 'colorScheme')}
          options={schemeOptions}
          value={state.settings.colorScheme}
          onSelect={(v) => dispatch({ type: 'SET_COLOR_SCHEME', scheme: v as ColorScheme })}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === 'font' && (
        <OptionPicker
          open
          title={t(lang, 'font')}
          options={fontOptions}
          value={state.settings.font ?? 'system'}
          onSelect={(v) => dispatch({ type: 'SET_FONT', font: v as FontChoice })}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === 'billAlert' && (
        <OptionPicker
          open
          title={t(lang, 'billAlertWindow')}
          options={billAlertOptions}
          value={String(state.settings.billAlertDays)}
          onSelect={(v) => dispatch({ type: 'SET_BILL_ALERT_DAYS', days: Number(v) })}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === 'newKind' && (
        <OptionPicker
          open
          title={t(lang, 'profileKind')}
          options={kindOptions}
          value={newKind}
          onSelect={(v) => setNewKind(v as ProfileKind)}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === 'newPreset' && (
        <OptionPicker
          open
          title={t(lang, 'preset')}
          options={presetOptions}
          value={newPreset}
          onSelect={(v) => onPickPreset(v as PresetId)}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === 'newCurrency' && (
        <OptionPicker
          open
          title={t(lang, 'displayCurrency')}
          options={currencyOptions}
          value={newCurrency}
          onSelect={(v) => setNewCurrency(v as CurrencyCode)}
          onClose={() => setPicker(null)}
          searchable
          searchPlaceholder={t(lang, 'searchCurrencies')}
          emptyText={t(lang, 'noCurrencyMatch')}
        />
      )}
    </div>
  )
}
