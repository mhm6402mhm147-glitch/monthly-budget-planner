import { useState } from 'react'
import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney, uid } from '../utils/format'
import { subscriptionsMonthlyTotal } from '../utils/calculations'
import { MAX_AMOUNT } from '../utils/validation'

export default function Subscriptions() {
  const { state, dispatch } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', amount: '', cycle: 'Monthly' as 'Monthly' | 'Yearly', category: 'Software' })
  const monthly = subscriptionsMonthlyTotal(state.subscriptions)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const amount = Number(form.amount)
    if (!form.name.trim() || !Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) return
    dispatch({ type: 'ADD_SUBSCRIPTION', sub: { id: uid(), ...form, name: form.name.trim(), amount } })
    setShowForm(false)
  }

  return (
    <div>
      <h2 className="page-title">{t(lang, 'subscriptions')}</h2>
      <div className="kpi-grid">
        <div className="kpi"><div className="label">{t(lang, 'total')} {t(lang, 'perMonth')}</div><div className="value">{formatMoney(monthly, currency)}</div></div>
        <div className="kpi"><div className="label">{t(lang, 'total')} {t(lang, 'perYear')}</div><div className="value">{formatMoney(monthly * 12, currency)}</div></div>
      </div>
      <div className="card">
        <button className="primary" onClick={() => setShowForm(!showForm)}>{t(lang, 'addSubscription')}</button>
      </div>
      {showForm && (
        <form className="card form" onSubmit={submit}>
          <label>{t(lang, 'name')}<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>{t(lang, 'amount')}<input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></label>
          <label>{t(lang, 'type')}
            <select value={form.cycle} onChange={(e) => setForm({ ...form, cycle: e.target.value as 'Monthly' | 'Yearly' })}>
              <option value="Monthly">{t(lang, 'monthly')}</option>
              <option value="Yearly">{t(lang, 'yearly')}</option>
            </select>
          </label>
          <div className="row full">
            <button className="primary" type="submit">{t(lang, 'save')}</button>
            <button type="button" onClick={() => setShowForm(false)}>{t(lang, 'cancel')}</button>
          </div>
        </form>
      )}
      <div className="card">
        <div className="table-scroll"><table>
          <thead><tr><th>{t(lang, 'name')}</th><th>{t(lang, 'amount')}</th><th>{t(lang, 'type')}</th><th>{t(lang, 'category')}</th><th></th></tr></thead>
          <tbody>
            {state.subscriptions.map((s) => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td>{formatMoney(s.amount, currency)} {s.cycle === 'Monthly' ? t(lang, 'perMonth') : t(lang, 'perYear')}</td>
                <td>{s.cycle === 'Monthly' ? t(lang, 'monthly') : t(lang, 'yearly')}</td>
                <td>{s.category}</td>
                <td><button className="small danger" onClick={() => dispatch({ type: 'DELETE_SUBSCRIPTION', id: s.id })}>{t(lang, 'delete')}</button></td>
              </tr>
            ))}
          </tbody>
        </table></div>
        <p className="muted">{t(lang, 'cancelAllSaving')}: {formatMoney(monthly, currency)} {t(lang, 'perMonth')}.</p>
      </div>
    </div>
  )
}
