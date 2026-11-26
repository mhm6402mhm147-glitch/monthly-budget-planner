import type { AppState } from '../types'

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
  const s = String(value)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * Clean, Pandas-ready CSV. One row per transaction, amounts in USD
 * (the base currency), with the entry currency and the exchange rate
 * at the time of entry preserved, so historical reports stay accurate
 * even when live rates move.
 */
export function transactionsToCsv(state: AppState): string {
  const lines = [CSV_COLUMNS.join(',')]
  for (const tx of state.transactions) {
    const date = `${tx.month ?? state.month}-${tx.date.padStart(2, '0')}`
    lines.push(
      [
        date,
        tx.amount.toFixed(2),
        tx.currency ?? 'USD',
        tx.exchange_rate ?? 1,
        tx.category || '',
        tx.payment_method ?? 'Cash',
        tx.type,
        tx.name,
      ]
        .map(csvCell)
        .join(','),
    )
  }
  return lines.join('\n') + '\n'
}

export function downloadCsv(state: AppState, filename = 'transactions.csv'): void {
  const blob = new Blob([transactionsToCsv(state)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
