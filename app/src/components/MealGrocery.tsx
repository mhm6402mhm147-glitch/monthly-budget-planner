import { useState } from 'react'
import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney, uid } from '../utils/format'
import { MAX_AMOUNT, safeMoney, safeInt } from '../utils/validation'

export default function MealGrocery() {
  const { state, dispatch } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', qty: '1', amount: '' })
  // safeMoney per line: the raw `amount * qty` reduce NaN-poisoned
  // the groceries total on one hostile row.
  const total = state.groceries.reduce((s, g) => s + safeMoney(g.amount) * safeInt(g.qty, 1, 9999, 1), 0)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const amount = Number(form.amount)
    const qty = Number(form.qty)
    if (!form.name.trim() || !Number.isFinite(amount) || amount < 0) return
    // Quantity must be a whole number 1..9999, amount capped at $1bn:
    // 1e21 and qty 1e15 used to save and blow the line total up.
    if (!Number.isInteger(qty) || qty < 1 || qty > 9999) return
    if (amount > MAX_AMOUNT) return
    if (amount !== 0 && Math.round(amount * 100) === 0) return // sub-cent amounts round to $0.00
    dispatch({ type: 'ADD_GROCERY', item: { id: uid(), name: form.name.trim(), qty, amount, bought: false } })
    setShowForm(false)
  }

  return (
    <div>
      <h2 className="page-title">{t(lang, 'mealGrocery')}</h2>
      <div className="card">
        <h3>{t(lang, 'meals')}</h3>
        <div className="table-scroll"><table>
          <thead><tr><th>{t(lang, 'day')}</th><th>{t(lang, 'slot')}</th><th>{t(lang, 'name')}</th></tr></thead>
          <tbody>
            {state.meals.map((m) => (
              <tr key={m.id}><td>{m.day}</td><td>{m.slot}</td><td>{m.name}</td></tr>
            ))}
          </tbody>
        </table></div>
      </div>
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>{t(lang, 'groceries')}</h3>
          <strong>{t(lang, 'total')}: {formatMoney(total, currency)}</strong>
        </div>
        <button className="primary" onClick={() => setShowForm(!showForm)} style={{ marginTop: 12 }}>{t(lang, 'add')}</button>
        {showForm && (
          <form className="form" onSubmit={submit} style={{ marginTop: 12 }}>
            <label>{t(lang, 'name')}<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
            <label>{t(lang, 'qty')}<input type="number" min="1" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} /></label>
            <label>{t(lang, 'amount')}<input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></label>
            <div className="row full">
              <button className="primary" type="submit">{t(lang, 'save')}</button>
              <button type="button" onClick={() => setShowForm(false)}>{t(lang, 'cancel')}</button>
            </div>
          </form>
        )}
        <div className="table-scroll"><table style={{ marginTop: 12 }}>
          <thead><tr><th>{t(lang, 'name')}</th><th>{t(lang, 'qty')}</th><th>{t(lang, 'amount')}</th><th>{t(lang, 'bought')}</th></tr></thead>
          <tbody>
            {state.groceries.map((g) => (
              <tr key={g.id}>
                <td>{g.name}</td>
                <td>{g.qty}</td>
                <td>{formatMoney(safeMoney(g.amount) * safeInt(g.qty, 1, 9999, 1), currency)}</td>
                <td>
                  <input type="checkbox" checked={g.bought} onChange={() => dispatch({ type: 'TOGGLE_GROCERY', id: g.id })} aria-label={t(lang, 'bought')} />
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </div>
  )
}
