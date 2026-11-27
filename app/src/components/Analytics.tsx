import { useEffect, useRef } from 'react'
import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney } from '../utils/format'
import {
  averageDailySpend,
  expensesByCategory,
  expensesByDay,
  inMonth,
  projectedMonthEnd,
  topCategory,
  totalExpenses,
  totalIncome,
} from '../utils/calculations'
import { daysInMonth } from '../utils/validation'
import { downloadCsv } from '../utils/exportCsv'
import { DEMO_PREVIOUS_MONTH } from '../types'

const COLORS = ['#0F4C5C', '#E9C46A', '#1a6a7d', '#c9a227', '#5f7377', '#8a6d00']

function DonutChart({ data }: { data: { category: string; amount: number }[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const total = data.reduce((s, d) => s + d.amount, 0) || 1
    let start = -Math.PI / 2
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    data.forEach((d, i) => {
      const angle = (d.amount / total) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(110, 100)
      ctx.arc(110, 100, 85, start, start + angle)
      ctx.closePath()
      ctx.fillStyle = COLORS[i % COLORS.length]
      ctx.fill()
      start += angle
    })
    ctx.beginPath()
    ctx.arc(110, 100, 48, 0, Math.PI * 2)
    ctx.fillStyle = '#fff'
    ctx.fill()
  }, [data])
  return <canvas ref={ref} width={220} height={200} aria-label="Category breakdown chart" />
}

function DailyBurnChart({ days }: { days: number[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const max = Math.max(...days, 1)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const barW = 280 / days.length
    days.forEach((v, i) => {
      const h = (v / max) * 140
      ctx.fillStyle = v > 0 ? '#0F4C5C' : '#e3e8e8'
      ctx.fillRect(10 + i * barW, 160 - h, Math.max(2, barW - 1), h || 2)
    })
    ctx.fillStyle = '#1c2b2e'
    ctx.font = '12px sans-serif'
    ctx.fillText('Day 1', 10, 178)
    ctx.fillText(`Day ${days.length}`, 260, 178)
  }, [days])
  return <canvas ref={ref} width={300} height={190} aria-label="Daily burn rate chart" />
}

export default function Analytics() {
  const { state } = useStore()
  const lang = state.settings.language
  const currency = state.settings.currency ?? 'USD'
  const monthTx = inMonth(state.transactions, state.month)
  const income = totalIncome(monthTx)
  const expenses = totalExpenses(monthTx)
  const byCategory = expensesByCategory(monthTx)
  const top = topCategory(monthTx)
  const { avg, elapsedDays } = averageDailySpend(monthTx)
  const monthDays = daysInMonth(state.month)
  const projected = projectedMonthEnd(monthTx, monthDays)
  const daily = expensesByDay(monthTx, monthDays)
  const prev = DEMO_PREVIOUS_MONTH
  const momChange = ((expenses - prev.expenses) / prev.expenses) * 100
  const momIncomeChange = ((income - prev.income) / prev.income) * 100
  // The conclusion is computed from the numbers, not hardcoded:
  // spending grew faster only when its MoM % beats income's MoM %.
  const spendingGrewFaster = momChange > momIncomeChange

  return (
    <div>
      <h2 className="page-title">{t(lang, 'analytics')}</h2>
      <p className="muted">
        {t(lang, 'monthOverMonth')} — {state.month} vs {prev.month} (demo comparison).
      </p>

      <div className="kpi-grid">
        <div className="kpi">
          <div className="label">{t(lang, 'topCategory')}</div>
          <div className="value">{top ? `${top.category || '—'} · ${formatMoney(top.amount, currency)}` : '—'}</div>
        </div>
        <div className="kpi">
          <div className="label">{t(lang, 'averageDailySpend')}</div>
          <div className="value">{formatMoney(avg, currency)}</div>
          <div className="label">{t(lang, 'expenses')} / {elapsedDays} {t(lang, 'days')}</div>
        </div>
        <div className="kpi gold">
          <div className="label">{t(lang, 'projectedMonthEnd')}</div>
          <div className="value">{formatMoney(projected, currency)}</div>
        </div>
        <div className="kpi">
          <div className="label">{t(lang, 'monthOverMonth')}</div>
          <div className="value">{momChange >= 0 ? '+' : ''}{momChange.toFixed(1)}%</div>
          <div className="label">{t(lang, 'expenses')} vs {prev.month}</div>
        </div>
      </div>

      {expenses === 0 && (
        <div className="card">
          <p className="muted">{t(lang, 'noEntriesYet')} {t(lang, 'recordExpenseToSee')}</p>
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <h3>{t(lang, 'spendingByCategory')}</h3>
          <DonutChart data={byCategory} />
          <ul>
            {byCategory.map((d) => (
              <li key={d.category || 'none'}>
                {d.category || '—'}: {formatMoney(d.amount, currency)} ({((d.amount / (expenses || 1)) * 100).toFixed(1)}%)
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h3>{t(lang, 'dailyBurnRate')}</h3>
          <DailyBurnChart days={daily} />
          <p className="muted">
            {t(lang, 'averageDailySpend')}: {formatMoney(avg, currency)} · {t(lang, 'projectedMonthEnd')}: {formatMoney(projected, currency)}
          </p>
        </div>
      </div>

      <div className="card">
        <h3>{t(lang, 'monthOverMonth')}</h3>
        <div className="table-scroll"><table>
          <thead>
            <tr><th>{t(lang, 'date')}</th><th>{t(lang, 'income')}</th><th>{t(lang, 'expenses')}</th><th>{t(lang, 'net')}</th></tr>
          </thead>
          <tbody>
            <tr><td>{prev.month} (demo)</td><td>{formatMoney(prev.income, currency)}</td><td>{formatMoney(prev.expenses, currency)}</td><td>{formatMoney(prev.income - prev.expenses, currency)}</td></tr>
            <tr><td>{state.month}</td><td>{formatMoney(income, currency)}</td><td>{formatMoney(expenses, currency)}</td><td>{formatMoney(income - expenses, currency)}</td></tr>
            <tr><td>{t(lang, 'monthOverMonth')}</td><td>{momIncomeChange >= 0 ? '+' : ''}{momIncomeChange.toFixed(1)}%</td><td>{momChange >= 0 ? '+' : ''}{momChange.toFixed(1)}%</td><td>—</td></tr>
          </tbody>
        </table></div>
        <p className="muted">
          Inflation note (demo): expenses are {momChange.toFixed(1)}% higher than {prev.month}, while income is {momIncomeChange.toFixed(1)}% higher — so {spendingGrewFaster ? 'spending grew faster than income' : 'income grew faster than spending'} this month.
          The {prev.month} figures are demo comparison data, not a second month of transactions.
        </p>
      </div>

      <div className="card">
        <h3>{t(lang, 'exportCsv')}</h3>
        <p className="muted">
          Downloads transactions.csv — date, amount_usd, currency, exchange_rate, category, payment_method, type, description — ready to load in Pandas (see data-science/).
        </p>
        <button className="primary" onClick={() => downloadCsv(state)}>
          ⬇ {t(lang, 'exportCsv')}
        </button>
      </div>
    </div>
  )
}
