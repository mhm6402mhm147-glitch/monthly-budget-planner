import type { AppState } from '../types'
import { isValidMonth, sanitizeDay, safeMoney, safeString } from './validation'

export const CSV_COLUMNS = [
  'date',
  'amount_usd',
  'currency',
  'exchange_rate',
  'category',
  'payment_method',
  'type',
  'description',
] as const

function csvCell(value: string | number): string {
  const s = String(value ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * Clean, Pandas-ready CSV. One row per transaction, amounts in USD
 * (the base currency), with the entry currency and the exchange rate
 * at the time of entry preserved, so historical reports stay accurate
 * even when live rates move.
 *
 * Every row is sanitised: a malformed transaction (missing date,
 * string/NaN amount, missing name) can never throw — it gets safe
 * defaults instead, so Export always produces a file.
 */
export function transactionsToCsv(state: AppState): string {
  const lines = [CSV_COLUMNS.join(',')]
  const txs = Array.isArray(state?.transactions) ? state.transactions : []
  for (const tx of txs) {
    if (!tx || typeof tx !== 'object') continue
    const month = isValidMonth(tx.month) ? tx.month : isValidMonth(state?.month) ? state.month : '2026-11'
    const day = sanitizeDay(tx.date, month) ?? '01'
    const date = `${month}-${day}`
    const amount = safeMoney(tx.amount)
    const rate = typeof tx.exchange_rate === 'number' && Number.isFinite(tx.exchange_rate) && tx.exchange_rate > 0
      ? tx.exchange_rate
      : 1
    lines.push(
      [
        date,
        amount.toFixed(2),
        safeString(tx.currency) || 'USD',
        rate,
        safeString(tx.category),
        safeString(tx.payment_method) || 'Cash',
        tx.type === 'Income' ? 'Income' : 'Expense',
        safeString(tx.name),
      ]
        .map(csvCell)
        .join(','),
    )
  }
  return lines.join('\n') + '\n'
}

export function downloadCsv(state: AppState, filename = 'transactions.csv'): void {
  // UTF-8 BOM so Arabic/Urdu/emoji open correctly in Excel on Windows
  // (without it Excel assumes Windows-1252 and the text garbles).
  const blob = new Blob(['\uFEFF' + transactionsToCsv(state)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
