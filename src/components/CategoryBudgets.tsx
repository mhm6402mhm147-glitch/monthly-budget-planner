import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import { inMonth, toUsdCents, fromUsdCents } from '../utils/calculations'

export default function CategoryBudgets() {
  const { state } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language

  const spentByCategory = new Map<string, number>()
  for (const tx of inMonth(state.transactions, state.month)) {
    if (tx.type !== 'Expense') continue
    spentByCategory.set(tx.category, (spentByCategory.get(tx.category) ?? 0) + toUsdCents(tx.amount))
  }
  for (const [k, v] of spentByCategory) spentByCategory.set(k, fromUsdCents(v))

  return (
    <div>
      <h2 className="page-title">{t(lang, 'categoryBudgets')}</h2>
      {state.budgets.map((b) => {
        const spent = spentByCategory.get(b.name) ?? 0
        // Floored at 0: a negative spent (hostile row) gave a negative bar width.
        const pct = b.amount > 0 ? Math.min(100, Math.max(0, (spent / b.amount) * 100)) : 0
        return (
          <div className="card" key={b.id}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <strong>{b.name}</strong>
              <span>{formatMoney(spent, currency)} / {formatMoney(b.amount, currency)}</span>
            </div>
            <div className="progress" style={{ marginTop: 8 }}>
              <div style={{ width: `${pct}%` }} />
            </div>
            <p className="muted" style={{ marginBottom: 0 }}>
              {t(lang, 'spent')}: {formatMoney(spent, currency)} · {t(lang, 'planned')}: {formatMoney(b.amount, currency)} · {t(lang, 'left')}: {formatMoney(Math.max(0, b.amount - spent), currency)}
            </p>
          </div>
        )
      })}
    </div>
  )
}
