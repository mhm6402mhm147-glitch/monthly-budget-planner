import { useMemo, useState } from 'react'
import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import { uid } from '../utils/format'
import type { Transaction, TransactionType } from '../types'

const CATEGORIES = ['', 'Housing', 'Groceries', 'Utilities', 'Transport', 'Subscriptions', 'Personal', 'Entertainment', 'Health', 'Food', 'Software']

export default function Transactions() {
  const { state, dispatch } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'All' | TransactionType>('All')
  const [catFilter, setCatFilter] = useState('')
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', type: 'Expense' as TransactionType, amount: '', category: '', date: '01' })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return state.transactions.filter((tx) => {
      if (typeFilter !== 'All' && tx.type !== typeFilter) return false
      if (catFilter && tx.category !== catFilter) return false
      if (q && !tx.name.toLowerCase().includes(q) && !tx.category.toLowerCase().includes(q)) return false
      return true
    })
  }, [state.transactions, search, typeFilter, catFilter])

  function openAdd() {
    setEditing(null)
    setForm({ name: '', type: 'Expense', amount: '', category: '', date: '01' })
    setShowForm(true)
  }

  function openEdit(tx: Transaction) {
    setEditing(tx)
    setForm({ name: tx.name, type: tx.type, amount: String(tx.amount), category: tx.category, date: tx.date })
    setShowForm(true)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const amount = Number(form.amount)
    if (!form.name.trim() || !Number.isFinite(amount) || amount <= 0) return
    if (editing) {
      dispatch({ type: 'UPDATE_TRANSACTION', tx: { ...editing, ...form, amount } })
    } else {
      dispatch({ type: 'ADD_TRANSACTION', tx: { id: uid(), ...form, amount } })
    }
    setShowForm(false)
  }

  return (
    <div>
      <h2 className="page-title">{t(lang, 'transactions')}</h2>
      <div className="card">
        <div className="row">
          <input
            aria-label={t(lang, 'search')}
            placeholder={t(lang, 'searchPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select aria-label={t(lang, 'type')} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'All' | TransactionType)}>
            <option value="All">{t(lang, 'all')}</option>
            <option value="Income">{t(lang, 'income')}</option>
            <option value="Expense">{t(lang, 'expenses')}</option>
          </select>
          <select aria-label={t(lang, 'category')} value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
            <option value="">{t(lang, 'all')}</option>
            {CATEGORIES.filter(Boolean).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button className="primary" onClick={openAdd}>{t(lang, 'addTransaction')}</button>
        </div>
      </div>

      {showForm && (
        <form className="card form" onSubmit={submit}>
          <label>{t(lang, 'description')}<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>{t(lang, 'type')}
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as TransactionType })}>
              <option value="Income">{t(lang, 'income')}</option>
              <option value="Expense">{t(lang, 'expenses')}</option>
            </select>
          </label>
          <label>{t(lang, 'amount')}<input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></label>
          <label>{t(lang, 'category')}
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c || t(lang, 'selectCategory')}</option>)}
            </select>
          </label>
          <label>{t(lang, 'date')}<input value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
          <div className="row full">
            <button className="primary" type="submit">{t(lang, 'save')}</button>
            <button type="button" onClick={() => setShowForm(false)}>{t(lang, 'cancel')}</button>
          </div>
        </form>
      )}

      <div className="card">
        {filtered.length === 0 ? (
          <p className="muted">{t(lang, 'noTransactions')}</p>
        ) : (
          <table>
            <thead><tr><th>{t(lang, 'date')}</th><th>{t(lang, 'description')}</th><th>{t(lang, 'category')}</th><th>{t(lang, 'type')}</th><th>{t(lang, 'amount')}</th><th></th></tr></thead>
            <tbody>
              {filtered.map((tx) => (
                <tr key={tx.id}>
                  <td>{tx.date}</td>
                  <td>{tx.name}</td>
                  <td>{tx.category || '—'}</td>
                  <td>{tx.type === 'Income' ? t(lang, 'income') : t(lang, 'expenses')}</td>
                  <td>{formatMoney(tx.amount, currency)}</td>
                  <td>
                    <button className="small" onClick={() => openEdit(tx)}>{t(lang, 'edit')}</button>{' '}
                    <button className="small danger" onClick={() => dispatch({ type: 'DELETE_TRANSACTION', id: tx.id })}>{t(lang, 'delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
