import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import { debtRemainingTotal } from '../utils/calculations'
import { safeMoney } from '../utils/validation'

export default function DebtPayoff() {
  const { state, dispatch } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const total = debtRemainingTotal(state.debts)

  return (
    <div>
      <h2 className="page-title">{t(lang, 'debtPayoff')}</h2>
      <div className="kpi-grid">
        <div className="kpi"><div className="label">{t(lang, 'remaining')}</div><div className="value">{formatMoney(total, currency)}</div></div>
      </div>
      {state.debts.map((d) => {
        const paid = Math.max(0, d.target - d.remaining)
        // Capped 0..100: a negative remaining used to push the bar past 100%.
        const pct = d.target > 0 ? Math.min(100, Math.max(0, (paid / d.target) * 100)) : 0
        return (
          <div className="card" key={d.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{d.name}</strong>
              <span>{formatMoney(d.remaining, currency)} {t(lang, 'remaining')} / {formatMoney(d.target, currency)}</span>
            </div>
            <div className="progress" style={{ marginTop: 8 }}><div style={{ width: `${pct}%` }} /></div>
            <p className="muted">{t(lang, 'progress')}: {pct.toFixed(1)}% · {d.interestRate}% APR</p>
            <label>{t(lang, 'remaining')}
              <input
                type="number" min="0" step="0.01" value={d.remaining}
                onChange={(e) => dispatch({ type: 'UPDATE_DEBT', debt: { ...d, remaining: safeMoney(Number(e.target.value)) } })}
              />
            </label>
          </div>
        )
      })}
    </div>
  )
}
