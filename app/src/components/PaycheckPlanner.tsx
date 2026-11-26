import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import { inMonth, totalIncome } from '../utils/calculations'

export default function PaycheckPlanner() {
  const { state } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const paycheck = totalIncome(inMonth(state.transactions, state.month))
  // 50 / 20 / 20 / 10 split
  const parts = [
    { label: 'Needs (50%)', amount: paycheck * 0.5 },
    { label: 'Savings (20%)', amount: paycheck * 0.2 },
    { label: 'Debt (20%)', amount: paycheck * 0.2 },
    { label: 'Fun (10%)', amount: paycheck * 0.1 },
  ]
  return (
    <div>
      <h2 className="page-title">{t(lang, 'paycheckPlanner')}</h2>
      <div className="card">
        <p>{t(lang, 'income')}: <strong>{formatMoney(paycheck, currency)}</strong></p>
        {parts.map((p) => (
          <div key={p.label} style={{ marginBottom: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span>{p.label}</span><strong>{formatMoney(p.amount, currency)}</strong>
            </div>
            <div className="progress"><div className="teal" style={{ width: `${(p.amount / Math.max(paycheck, 1)) * 100}%` }} /></div>
          </div>
        ))}
        <p className="muted">50 / 20 / 20 / 10 — needs, savings, debt, fun.</p>
        <p className="muted">{t(lang, 'paycheckForecastNote')}</p>
      </div>
    </div>
  )
}
