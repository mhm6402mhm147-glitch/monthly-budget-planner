import { useStore } from '../state/store'
import { useInflation } from '../state/inflation'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import { formatPercent } from '../utils/format'
import {
  detailedMonthlyTotals, forecastNext12, overallYoYExpense,
  projectedIncrement, recentAverage,
} from '../utils/forecast'

/**
 * 12-month forecast.
 *
 * Method (also shown in the UI, in plain words): take the average
 * monthly income and spending of the last 3 months, and raise both by
 * the projected increment. The increment starts from the latest US
 * consumer-price inflation (World Bank, fetched live) and is moved
 * halfway toward the user's own year-on-year spending trend — see
 * projectedIncrement() in utils/forecast.ts for the exact formula.
 * When the web fetch is unavailable, the user's own trend is used
 * alone. This is a simple model, not a guarantee.
 */
export default function Forecast() {
  const { state } = useStore()
  const lang = state.settings.language
  const currency = state.settings.currency ?? 'USD'
  const inflation = useInflation()

  const detailed = detailedMonthlyTotals(state.transactions)
  const ownYoY = overallYoYExpense(detailed, state.previousYear.months)
  const increment = projectedIncrement(inflation.cpiPct, ownYoY)
  const avg = recentAverage(state.transactions, state.month, 3)
  const rows = forecastNext12(state, increment)
  const yearIncome = rows.reduce((s, r) => s + r.income, 0)
  const yearExpenses = rows.reduce((s, r) => s + r.expenses, 0)

  const cpiLabel =
    inflation.cpiPct !== null
      ? `${formatPercent(inflation.cpiPct)} (${inflation.cpiYear ?? ''})`
      : '—'

  return (
    <div>
      <h2 className="page-title">{t(lang, 'forecast')}</h2>
      <div className="card">
        <p className="muted">{t(lang, 'forecastMethod')}</p>
        <p>
          {t(lang, 'cpiSource')}: <strong>{cpiLabel}</strong>
          {inflation.source === 'cached' ? ' · cached' : ''}
          {inflation.source === 'unavailable' ? ` · ${t(lang, 'ownTrendSource')}` : ''}
          {inflation.loading ? ' · …' : ''}
        </p>
        <p>
          {t(lang, 'yoyExpense')}: <strong>{ownYoY === null ? '—' : formatPercent(ownYoY)}</strong>
        </p>
        <p>
          {t(lang, 'projectedIncrement')}: <strong>{formatPercent(increment)}</strong>
        </p>
        <p className="muted">
          {t(lang, 'recentAverage')}: {formatMoney(avg.income, currency)} {t(lang, 'income')} ·{' '}
          {formatMoney(avg.expenses, currency)} {t(lang, 'expenses')}
          {avg.monthsUsed.length ? ` (${avg.monthsUsed.join(', ')})` : ''}
        </p>
        <button onClick={() => void inflation.refresh()} disabled={inflation.loading}>
          {inflation.loading ? '…' : `↻ ${t(lang, 'refresh')}`}
        </button>
      </div>
      <div className="card">
        <div className="table-scroll"><table>
          <thead>
            <tr>
              <th>{t(lang, 'date')}</th>
              <th>{t(lang, 'projectedIncome')}</th>
              <th>{t(lang, 'projectedExpenses')}</th>
              <th>{t(lang, 'projectedNet')}</th>
              <th>{t(lang, 'expenses')} {t(lang, 'vsLastYear')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month}>
                <td>{r.month}</td>
                <td>{formatMoney(r.income, currency)}</td>
                <td>{formatMoney(r.expenses, currency)}</td>
                <td>{formatMoney(r.net, currency)}</td>
                <td>{r.vsLastYearExpensesPct === null ? '—' : formatPercent(r.vsLastYearExpensesPct)}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
      <div className="card">
        <h3>{t(lang, 'yearEndTotal')}</h3>
        <p>
          {t(lang, 'projectedIncome')}: {formatMoney(Math.round(yearIncome * 100) / 100, currency)}
        </p>
        <p>
          {t(lang, 'projectedExpenses')}: {formatMoney(Math.round(yearExpenses * 100) / 100, currency)}
        </p>
        <p>
          <strong>{t(lang, 'projectedNet')}: {formatMoney(Math.round((yearIncome - yearExpenses) * 100) / 100, currency)}</strong>
        </p>
      </div>
    </div>
  )
}
