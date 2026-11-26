import { useEffect, useRef } from 'react'
import { useStore } from '../state/store'
import { t } from '../i18n/translations'
import { formatMoney, formatPercent } from '../utils/format'
import {
  expensesByCategory, inMonth, netAmount, savingsRate, totalExpenses, totalIncome,
} from '../utils/calculations'

function BarChart({ income, expenses }: { income: number; expenses: number }) {
  const { state } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const max = Math.max(income, expenses, 1)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const bars = [
      { label: 'Income', value: income, color: '#0F4C5C' },
      { label: 'Expenses', value: expenses, color: '#E9C46A' },
    ]
    bars.forEach((bar, i) => {
      const x = 30 + i * 130
      const h = (bar.value / max) * 140
      ctx.fillStyle = bar.color
      ctx.fillRect(x, 170 - h, 90, h)
      ctx.fillStyle = '#1c2b2e'
      ctx.font = '13px sans-serif'
      ctx.fillText(bar.label, x, 190)
      ctx.fillText(formatMoney(bar.value, currency), x, 155 - h)
    })
  }, [income, expenses, currency])
  return <canvas ref={ref} width={300} height={200} aria-label="Cash flow chart" />
}

function DonutChart({ data }: { data: { category: string; amount: number }[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const total = data.reduce((s, d) => s + d.amount, 0) || 1
    const colors = ['#0F4C5C', '#E9C46A', '#1a6a7d', '#c9a227', '#5f7377', '#8a6d00']
    let start = -Math.PI / 2
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    data.forEach((d, i) => {
      const angle = (d.amount / total) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(110, 100)
      ctx.arc(110, 100, 85, start, start + angle)
      ctx.closePath()
      ctx.fillStyle = colors[i % colors.length]
      ctx.fill()
      start += angle
    })
    ctx.beginPath()
    ctx.arc(110, 100, 48, 0, Math.PI * 2)
    ctx.fillStyle = '#fff'
    ctx.fill()
  }, [data])
  return <canvas ref={ref} width={220} height={200} aria-label="Spending by category chart" />
}

export default function Dashboard() {
  const { state } = useStore()
  const currency = state.settings.currency ?? 'USD'
  const lang = state.settings.language
  const monthTx = inMonth(state.transactions, state.month)
  const income = totalIncome(monthTx)
  const expenses = totalExpenses(monthTx)
  const net = netAmount(monthTx)
  const rate = savingsRate(monthTx)
  const byCategory = expensesByCategory(monthTx)

  return (
    <div>
      <h2 className="page-title">{t(lang, 'dashboard')}</h2>
      <div className="kpi-grid">
        <div className="kpi"><div className="label">{t(lang, 'income')}</div><div className="value">{formatMoney(income, currency)}</div></div>
        <div className="kpi"><div className="label">{t(lang, 'expenses')}</div><div className="value">{formatMoney(expenses, currency)}</div></div>
        <div className="kpi gold"><div className="label">{t(lang, 'net')}</div><div className="value">{formatMoney(net, currency)}</div></div>
        <div className="kpi"><div className="label">{t(lang, 'savingsRate')}</div><div className="value">{formatPercent(rate)}</div></div>
      </div>
      <div className="grid-2">
        <div className="card">
          <h3>{t(lang, 'cashFlow')}</h3>
          <BarChart income={income} expenses={expenses} />
        </div>
        <div className="card">
          <h3>{t(lang, 'spendingByCategory')}</h3>
          <DonutChart data={byCategory} />
          <ul>
            {byCategory.map((d) => (
              <li key={d.category}>{d.category}: {formatMoney(d.amount, currency)}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="card">
        <h3>{t(lang, 'billsTracker')}</h3>
        <p className="muted">
          {state.bills.filter((b) => !b.paid).length} {t(lang, 'unpaid')} · {state.bills.filter((b) => b.paid).length} {t(lang, 'paid')}
        </p>
      </div>
    </div>
  )
}
