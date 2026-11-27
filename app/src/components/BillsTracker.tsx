import { useState } from 'react'
import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney, todayDay, uid } from '../utils/format'
import { MAX_AMOUNT, safeMoney } from '../utils/validation'

export default function BillsTracker() {
  const { state, dispatch } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const today = todayDay()
  const alertDays = state.settings.billAlertDays
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', amount: '', dueDay: '1', category: 'Utilities' })

  function status(b: { dueDay: number; paid: boolean }) {
    if (b.paid) return 'paid'
    if (b.dueDay < today) return 'overdue'
    if (b.dueDay - today <= alertDays) return 'upcoming'
    return 'later'
  }

  const overdue = state.bills.filter((b) => !b.paid && b.dueDay < today)
  const upcoming = state.bills.filter((b) => !b.paid && b.dueDay >= today && b.dueDay - today <= alertDays)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const amount = Number(form.amount)
    const dueDay = Number(form.dueDay)
    if (!form.name.trim() || !Number.isFinite(amount) || amount <= 0) return
    // Due day must be a real day of a month (1-31); 0/99 used to save.
    // Amount capped at $1bn and sub-cent amounts rejected, like the
    // transaction form (1e21 used to save here).
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return
    if (amount > MAX_AMOUNT || Math.round(amount * 100) === 0) return
    dispatch({ type: 'ADD_BILL', bill: { id: uid(), name: form.name.trim(), amount, dueDay, category: form.category, paid: false } })
    setShowForm(false)
  }

  return (
    <div>
      <h2 className="page-title">{t(lang, 'billsTracker')}</h2>

      {overdue.map((b) => (
        <div className="alert overdue" key={b.id}>⚠ {b.name} — {formatMoney(b.amount, currency)} · {t(lang, 'overdue')} ({t(lang, 'due')} {b.dueDay})</div>
      ))}
      {upcoming.map((b) => (
        <div className="alert" key={b.id}>{b.name} — {formatMoney(b.amount, currency)} · {t(lang, 'upcoming')} ({t(lang, 'due')} {b.dueDay})</div>
      ))}

      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>{t(lang, 'total')}: {formatMoney(state.bills.reduce((s, b) => s + safeMoney(b.amount), 0), currency)}</strong>
          <button className="primary" onClick={() => setShowForm(!showForm)}>{t(lang, 'addBill')}</button>
        </div>
      </div>

      {showForm && (
        <form className="card form" onSubmit={submit}>
          <label>{t(lang, 'name')}<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>{t(lang, 'amount')}<input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></label>
          <label>{t(lang, 'due')}<input type="number" min="1" max="31" value={form.dueDay} onChange={(e) => setForm({ ...form, dueDay: e.target.value })} /></label>
          <div className="row full">
            <button className="primary" type="submit">{t(lang, 'save')}</button>
            <button type="button" onClick={() => setShowForm(false)}>{t(lang, 'cancel')}</button>
          </div>
        </form>
      )}

      <div className="card">
        <div className="table-scroll"><table>
          <thead><tr><th>{t(lang, 'name')}</th><th>{t(lang, 'amount')}</th><th>{t(lang, 'due')}</th><th>{t(lang, 'paid')}</th><th></th></tr></thead>
          <tbody>
            {state.bills.map((b) => (
              <tr key={b.id}>
                <td>{b.name}</td>
                <td>{formatMoney(b.amount, currency)}</td>
                <td>{b.dueDay}</td>
                <td><span className={`badge ${status(b)}`}>{b.paid ? t(lang, 'paid') : status(b) === 'overdue' ? t(lang, 'overdue') : status(b) === 'later' ? `${t(lang, 'due')} ${b.dueDay}` : t(lang, 'upcoming')}</span></td>
                <td>
                  <button className="small" onClick={() => dispatch({ type: 'TOGGLE_BILL_PAID', id: b.id })}>
                    {b.paid ? t(lang, 'markUnpaid') : t(lang, 'markPaid')}
                  </button>{' '}
                  <button className="small danger" onClick={() => dispatch({ type: 'DELETE_BILL', id: b.id })}>{t(lang, 'delete')}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  )
}
