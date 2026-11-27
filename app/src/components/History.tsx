import { useMemo, useState } from 'react'
import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import { inMonth, totalExpenses, totalIncome } from '../utils/calculations'

/**
 * Two-year history.
 *
 * Current year: DETAILED records — every transaction, grouped by
 * month, with monthly totals. Previous year: TOTALS ONLY — one income
 * and one expense total per month; individual transactions are not
 * stored for last year, and the UI says so.
 */
export default function History() {
  const { state } = useStore()
  const lang = state.settings.language
  const currency = state.settings.currency ?? 'USD'
  const currentYear = state.month.slice(0, 4)
  const [selected, setSelected] = useState(state.month)

  const detailedMonths = useMemo(() => {
    const months = [...new Set(state.transactions.map((t) => t.month ?? state.month))]
    return months.filter((m) => m.startsWith(currentYear)).sort()
  }, [state.transactions, state.month, currentYear])

  const isDetailed = selected.startsWith(currentYear)
  const monthTx = inMonth(state.transactions, selected)
  const prevTotals = state.previousYear.months.find((m) => m.month === selected)

  return (
    <div>
      <h2 className="page-title">{t(lang, 'history')}</h2>
      <div className="card">
        <h3>{t(lang, 'currentYearDetailed')} ({currentYear})</h3>
        <div className="lang-grid">
          {detailedMonths.map((m) => (
            <button
              key={m}
              className={selected === m ? 'active' : ''}
              onClick={() => setSelected(m)}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <div className="card">
        <h3>{t(lang, 'previousYearTotals')} ({state.previousYear.year})</h3>
        <p className="muted">{t(lang, 'totalsOnlyNote')}</p>
        <div className="lang-grid">
          {state.previousYear.months.map((m) => (
            <button
              key={m.month}
              className={selected === m.month ? 'active' : ''}
              onClick={() => setSelected(m.month)}
            >
              {m.month}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>{t(lang, 'selectMonth')}: {selected}</h3>
        {isDetailed ? (
          <>
            <p>
              {t(lang, 'income')}: {formatMoney(totalIncome(monthTx), currency)} ·{' '}
              {t(lang, 'expenses')}: {formatMoney(totalExpenses(monthTx), currency)} ·{' '}
              <strong>{t(lang, 'net')}: {formatMoney(totalIncome(monthTx) - totalExpenses(monthTx), currency)}</strong>
            </p>
            {monthTx.length === 0 ? (
              <p className="muted">{t(lang, 'noTransactions')}</p>
            ) : (
              <div className="table-scroll"><table>
                <thead><tr><th>{t(lang, 'date')}</th><th>{t(lang, 'description')}</th><th>{t(lang, 'category')}</th><th>{t(lang, 'type')}</th><th>{t(lang, 'amount')}</th></tr></thead>
                <tbody>
                  {monthTx.map((tx) => (
                    <tr key={tx.id}>
                      <td>{tx.date}</td>
                      <td>{tx.name}{tx.recurringRuleId ? ' ↻' : ''}</td>
                      <td>{tx.category || '—'}</td>
                      <td>{tx.type === 'Income' ? t(lang, 'income') : t(lang, 'expenses')}</td>
                      <td>{formatMoney(tx.amount, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </>
        ) : prevTotals ? (
          <>
            <p className="muted">{t(lang, 'totalsOnlyNote')}</p>
            <p>
              {t(lang, 'income')}: {formatMoney(prevTotals.income, currency)}
            </p>
            <p>
              {t(lang, 'expenses')}: {formatMoney(prevTotals.expenses, currency)}
            </p>
            <p>
              <strong>{t(lang, 'net')}: {formatMoney(prevTotals.income - prevTotals.expenses, currency)}</strong>
            </p>
          </>
        ) : (
          <p className="muted">{t(lang, 'noEntriesYet')}</p>
        )}
      </div>
    </div>
  )
}
