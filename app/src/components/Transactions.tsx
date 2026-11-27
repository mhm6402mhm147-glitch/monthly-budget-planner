import { useMemo, useState } from 'react'
import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import { uid } from '../utils/format'
import type { PaymentMethod, RecurringRule, Transaction, TransactionType } from '../types'
import { rateFor } from '../data/currencies'
import { inMonth } from '../utils/calculations'
import { isValidDay, isValidMonth, MAX_AMOUNT } from '../utils/validation'

const CATEGORIES = ['', 'Housing', 'Groceries', 'Utilities', 'Transport', 'Subscriptions', 'Personal', 'Entertainment', 'Health', 'Food', 'Software']

export default function Transactions() {
  const { state, dispatch, deleteTransaction } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'All' | TransactionType>('All')
  const [catFilter, setCatFilter] = useState('')
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ name: '', type: 'Expense' as TransactionType, amount: '', category: '', date: '01', payment_method: 'Cash' as PaymentMethod })
  const [formError, setFormError] = useState('')
  // Currency-aware editor (adapted from ChatGPT's RecordEditor):
  // capture the exchange rate when the form opens and keep it while
  // the form is open, so a background live-rate refresh cannot change
  // the conversion mid-edit.
  const [openingRate, setOpeningRate] = useState(1)

  // Recurring-rule form state. End limit is one of: none, an end
  // month, or a number of occurrences.
  const [showRuleForm, setShowRuleForm] = useState(false)
  const [ruleForm, setRuleForm] = useState({
    name: '', type: 'Expense' as TransactionType, amount: '', category: '',
    dayOfMonth: '1', startMonth: state.month, endKind: 'none' as 'none' | 'month' | 'count',
    endMonth: state.month, occurrences: '12', payment_method: 'Cash' as PaymentMethod,
  })
  const [ruleError, setRuleError] = useState('')

  function submitRule(e: React.FormEvent) {
    e.preventDefault()
    const entered = Number(ruleForm.amount)
    const day = Number(ruleForm.dayOfMonth)
    if (!ruleForm.name.trim()) { setRuleError(t(lang, 'completeRequiredFields')); return }
    if (!Number.isFinite(entered) || entered <= 0 || Math.round(entered * 100) === 0) { setRuleError(t(lang, 'enterValidAmount')); return }
    if (entered > MAX_AMOUNT) { setRuleError(t(lang, 'enterValidAmount')); return }
    if (!Number.isInteger(day) || day < 1 || day > 31) { setRuleError(t(lang, 'enterValidAmount')); return }
    if (!isValidMonth(ruleForm.startMonth)) { setRuleError(t(lang, 'enterValidAmount')); return }
    if (ruleForm.endKind === 'month' && (!isValidMonth(ruleForm.endMonth) || ruleForm.endMonth < ruleForm.startMonth)) { setRuleError(t(lang, 'enterValidAmount')); return }
    const occ = Number(ruleForm.occurrences)
    if (ruleForm.endKind === 'count' && (!Number.isInteger(occ) || occ < 1)) { setRuleError(t(lang, 'enterValidAmount')); return }
    setRuleError('')
    const rate = rateFor(currency)
    const amount = Math.round((currency === 'USD' ? entered : entered / rate) * 100) / 100
    const rule: RecurringRule = {
      id: uid(),
      name: ruleForm.name.trim(),
      type: ruleForm.type,
      amount,
      category: ruleForm.category,
      dayOfMonth: day,
      startMonth: ruleForm.startMonth,
      ...(ruleForm.endKind === 'month' ? { endMonth: ruleForm.endMonth } : {}),
      ...(ruleForm.endKind === 'count' ? { occurrences: occ } : {}),
      currency,
      exchange_rate: rate,
      payment_method: ruleForm.payment_method,
    }
    dispatch({ type: 'ADD_RECURRING_RULE', rule })
    setShowRuleForm(false)
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return inMonth(state.transactions, state.month).filter((tx) => {
      if (typeFilter !== 'All' && tx.type !== typeFilter) return false
      if (catFilter && tx.category !== catFilter) return false
      if (q && !tx.name.toLowerCase().includes(q) && !tx.category.toLowerCase().includes(q)) return false
      return true
    })
  }, [state.transactions, state.month, search, typeFilter, catFilter])

  function openAdd() {
    setOpeningRate(rateFor(currency))
    setEditing(null)
    setForm({ name: '', type: 'Expense', amount: '', category: '', date: '01', payment_method: 'Cash' })
    setShowForm(true)
  }

  function openEdit(tx: Transaction) {
    const rate = rateFor(currency)
    setOpeningRate(rate)
    setEditing(tx)
    // Show the amount in the display currency; it is converted back to USD on save.
    const displayAmount = tx.amount * rate
    setForm({ name: tx.name, type: tx.type, amount: String(Math.round(displayAmount * 100) / 100), category: tx.category, date: tx.date, payment_method: tx.payment_method ?? 'Cash' })
    setShowForm(true)
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const entered = Number(form.amount)
    if (!form.name.trim()) { setFormError(t(lang, 'completeRequiredFields')); return }
    if (!Number.isFinite(entered) || entered <= 0) { setFormError(t(lang, 'enterValidAmount')); return }
    // Sub-cent amounts round to $0.00 on save — reject them up front.
    if (Math.round(entered * 100) === 0) { setFormError(t(lang, 'enterValidAmount')); return }
    // Cap: above $1bn integer-cent math loses precision.
    if (entered > MAX_AMOUNT) { setFormError(t(lang, 'enterValidAmount')); return }
    // Date must be a real day of the budget month ("abc", "99", "32" rejected).
    if (!isValidDay(form.date, state.month)) { setFormError(t(lang, 'enterValidAmount')); return }
    setFormError('')
    // The amount is entered in the display currency. Convert it to USD
    // (the base currency) at the live rate right now, and store that
    // rate with the record, so historical reports stay accurate.
    const rate = openingRate
    const amount = Math.round((currency === 'USD' ? entered : entered / rate) * 100) / 100
    const tx: Transaction = {
      id: editing ? editing.id : uid(),
      name: form.name.trim(),
      type: form.type,
      amount,
      category: form.category,
      // Zero-pad: the number input returns "3", but dates are stored "03" everywhere else.
      date: form.date.padStart(2, '0'),
      month: state.month,
      currency,
      exchange_rate: rate,
      payment_method: form.payment_method,
    }
    dispatch({ type: editing ? 'UPDATE_TRANSACTION' : 'ADD_TRANSACTION', tx })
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
          {formError && <p className="danger-text">{formError}</p>}
          {currency !== 'USD' && (
            <p className="muted">Amount entered in {currency} at the rate when this form opened: 1 USD = {openingRate} {currency}. Converted to USD on save.</p>
          )}
          <label>{t(lang, 'description')}<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
          <label>{t(lang, 'type')}
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as TransactionType })}>
              <option value="Income">{t(lang, 'income')}</option>
              <option value="Expense">{t(lang, 'expenses')}</option>
            </select>
          </label>
          <label>{t(lang, 'amount')} ({currency})<input type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></label>
          <label>{t(lang, 'category')}
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c || t(lang, 'selectCategory')}</option>)}
            </select>
          </label>
          <label>{t(lang, 'paymentMethod')}
            <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value as PaymentMethod })}>
              <option value="Cash">Cash</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>
          </label>
          <label>{t(lang, 'date')}<input type="number" min="1" max="31" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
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
          <div className="table-scroll"><table>
            <thead><tr><th>{t(lang, 'date')}</th><th>{t(lang, 'description')}</th><th>{t(lang, 'category')}</th><th>{t(lang, 'type')}</th><th>{t(lang, 'paymentMethod')}</th><th>{t(lang, 'amount')}</th><th></th></tr></thead>
            <tbody>
              {filtered.map((tx) => (
                <tr key={tx.id}>
                  <td>{tx.date}</td>
                  <td>{tx.name}{tx.recurringRuleId ? ' ↻' : ''}</td>
                  <td>{tx.category || '—'}</td>
                  <td>{tx.type === 'Income' ? t(lang, 'income') : t(lang, 'expenses')}</td>
                  <td>{tx.payment_method ?? '—'}</td>
                  <td>{formatMoney(tx.amount, currency)}</td>
                  <td>
                    <button className="small" onClick={() => openEdit(tx)}>{t(lang, 'edit')}</button>{' '}
                    <button className="small danger" onClick={() => deleteTransaction(tx.id)}>{t(lang, 'delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>

      <div className="card">
        <h3>↻ {t(lang, 'recurring')}</h3>
        <p className="muted">{t(lang, 'recurringNote')}</p>
        {state.recurringRules.length === 0 ? (
          <p className="muted">{t(lang, 'noRecurring')}</p>
        ) : (
          <div className="table-scroll"><table>
            <thead><tr><th>{t(lang, 'description')}</th><th>{t(lang, 'type')}</th><th>{t(lang, 'amount')}</th><th>{t(lang, 'dayOfMonth')}</th><th>{t(lang, 'startMonth')}</th><th>{t(lang, 'endMonth')}</th><th></th></tr></thead>
            <tbody>
              {state.recurringRules.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{r.type === 'Income' ? t(lang, 'income') : t(lang, 'expenses')}</td>
                  <td>{formatMoney(r.amount, currency)}</td>
                  <td>{r.dayOfMonth}</td>
                  <td>{r.startMonth}</td>
                  <td>{r.endMonth ?? (r.occurrences !== undefined ? `${r.occurrences}×` : t(lang, 'unlimited'))}</td>
                  <td>
                    <button className="small danger" onClick={() => dispatch({ type: 'DELETE_RECURRING_RULE', id: r.id })}>{t(lang, 'delete')}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
        <div className="row full">
          <button className="primary" onClick={() => { setRuleForm({ name: '', type: 'Expense', amount: '', category: '', dayOfMonth: '1', startMonth: state.month, endKind: 'none', endMonth: state.month, occurrences: '12', payment_method: 'Cash' }); setShowRuleForm(!showRuleForm) }}>
            {t(lang, 'addRecurring')}
          </button>
        </div>
        {showRuleForm && (
          <form className="card form" onSubmit={submitRule}>
            {ruleError && <p className="danger-text">{ruleError}</p>}
            <label>{t(lang, 'description')}<input value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} required /></label>
            <label>{t(lang, 'type')}
              <select value={ruleForm.type} onChange={(e) => setRuleForm({ ...ruleForm, type: e.target.value as TransactionType })}>
                <option value="Income">{t(lang, 'income')}</option>
                <option value="Expense">{t(lang, 'expenses')}</option>
              </select>
            </label>
            <label>{t(lang, 'amount')} ({currency})<input type="number" step="0.01" min="0" value={ruleForm.amount} onChange={(e) => setRuleForm({ ...ruleForm, amount: e.target.value })} required /></label>
            <label>{t(lang, 'category')}
              <select value={ruleForm.category} onChange={(e) => setRuleForm({ ...ruleForm, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c || t(lang, 'selectCategory')}</option>)}
              </select>
            </label>
            <label>{t(lang, 'paymentMethod')}
              <select value={ruleForm.payment_method} onChange={(e) => setRuleForm({ ...ruleForm, payment_method: e.target.value as PaymentMethod })}>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </label>
            <label>{t(lang, 'dayOfMonth')}<input type="number" min="1" max="31" value={ruleForm.dayOfMonth} onChange={(e) => setRuleForm({ ...ruleForm, dayOfMonth: e.target.value })} /></label>
            <label>{t(lang, 'startMonth')}<input type="month" value={ruleForm.startMonth} onChange={(e) => setRuleForm({ ...ruleForm, startMonth: e.target.value })} /></label>
            <label>{t(lang, 'endMonth')}
              <select value={ruleForm.endKind} onChange={(e) => setRuleForm({ ...ruleForm, endKind: e.target.value as 'none' | 'month' | 'count' })}>
                <option value="none">{t(lang, 'unlimited')}</option>
                <option value="month">{t(lang, 'endMonth')}</option>
                <option value="count">{t(lang, 'occurrences')}</option>
              </select>
            </label>
            {ruleForm.endKind === 'month' && (
              <label>{t(lang, 'endMonth')}<input type="month" value={ruleForm.endMonth} onChange={(e) => setRuleForm({ ...ruleForm, endMonth: e.target.value })} /></label>
            )}
            {ruleForm.endKind === 'count' && (
              <label>{t(lang, 'occurrences')}<input type="number" min="1" value={ruleForm.occurrences} onChange={(e) => setRuleForm({ ...ruleForm, occurrences: e.target.value })} /></label>
            )}
            <div className="row full">
              <button className="primary" type="submit">{t(lang, 'save')}</button>
              <button type="button" onClick={() => setShowRuleForm(false)}>{t(lang, 'cancel')}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
