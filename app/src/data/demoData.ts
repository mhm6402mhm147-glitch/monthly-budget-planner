import type { AppState, MonthTotals, Transaction } from '../types'

/**
 * Demo seed data. Every total in the UI is computed from these rows —
 * nothing is hard-coded in the components.
 *
 * Income:    3200.00 + 350.00                       = $3,550.00
 * Expenses:  1050 + 345.50 + 162.23 + 160 + 319.27
 *            + 94.00                               = $2,131.00
 * Net:       3550 − 2131                            = $1,419.00  (39.97%)
 * Subscriptions (monthly): 79.99 + 65 + 15.49 + 11.99 + 29.99
 *            + 9.99 + 24.99 + 19.99 + 49.99 + 11.85 = $319.27
 * Debt remaining: 9500 + 4000                      = $13,500
 * Savings:   2000 + 570 + 200                       = $2,770 of $9,000
 * Net worth: (58000 + 9970 + 3900) − 13500         = $58,370
 * 52-week challenge: 1 + 2 + … + 52                = $1,378
 *
 * Two-year history (demo): the current year 2026 holds DETAILED
 * transactions for Jan–Nov (November is the exact pattern above;
 * Jan–Oct vary it month to month), and 2025 holds TOTALS ONLY —
 * one income and one expense total per month, about 4–5% lower than
 * the same month in 2026, consistent with inflation. October 2026
 * sums to exactly income $3,400 / expenses $1,985, matching the
 * demo comparison month already used by the Analytics tab.
 */

// Jan–Oct 2026 demo variation (index 0 = January). October is pinned
// so its totals match the Analytics demo comparison month exactly.
const DEMO_2026_VARIATION = {
  freelance: [280, 320, 250, 410, 300, 360, 290, 380, 340, 200],
  groceries: [340, 355, 330, 365, 345, 370, 335, 360, 350, 320.5],
  utilities: [155, 170, 148, 162, 158, 175, 150, 168, 160, 145.23],
  fuel: [150, 165, 155, 170, 160, 175, 148, 162, 158, 150],
  personal: [85, 95, 80, 110, 90, 100, 75, 105, 88, 0],
}

function earlierMonths2026(): Transaction[] {
  const rows: Transaction[] = []
  for (let m = 1; m <= 10; m++) {
    const i = m - 1
    const month = `2026-${String(m).padStart(2, '0')}`
    const v = DEMO_2026_VARIATION
    const push = (
      id: string, name: string, type: 'Income' | 'Expense', amount: number,
      category: string, date: string, payment: Transaction['payment_method'],
    ) => {
      rows.push({
        id, name, type, amount, category, month, date,
        currency: 'USD', exchange_rate: 1, payment_method: payment,
      })
    }
    push(`tx-2026-${m}-1`, 'Paycheck', 'Income', 3200, '', '01', 'Bank Transfer')
    push(`tx-2026-${m}-2`, 'Freelance work', 'Income', v.freelance[i], '', '12', 'Bank Transfer')
    push(`tx-2026-${m}-3`, 'Rent', 'Expense', 1050, 'Housing', '03', 'Bank Transfer')
    push(`tx-2026-${m}-4`, 'Grocery shops', 'Expense', v.groceries[i], 'Groceries', '08', 'Card')
    push(`tx-2026-${m}-5`, 'Utility bills', 'Expense', v.utilities[i], 'Utilities', '10', 'Bank Transfer')
    push(`tx-2026-${m}-6`, 'Fuel and transit', 'Expense', v.fuel[i], 'Transport', '14', 'Card')
    push(`tx-2026-${m}-7`, 'Monthly subscriptions', 'Expense', 319.27, 'Subscriptions', '16', 'Card')
    if (v.personal[i] > 0) {
      push(`tx-2026-${m}-8`, 'Personal spending', 'Expense', v.personal[i], 'Personal', '18', 'Cash')
    }
  }
  return rows
}

/** 2025 totals-only history, derived from the 2026 demo months:
 *  income ≈ 96% and expenses ≈ 95% of the same month in 2026
 *  (≈ 4–5% year-on-year inflation). December has no 2026 month to
 *  compare with yet, so it uses November's level. */
function previousYear2025(): MonthTotals[] {
  const months: MonthTotals[] = []
  const totals2026: Record<string, { income: number; expenses: number }> = {}
  for (const tx of earlierMonths2026()) {
    const key = tx.month ?? '2026-11'
    const t = totals2026[key] ?? { income: 0, expenses: 0 }
    if (tx.type === 'Income') t.income += tx.amount
    else t.expenses += tx.amount
    totals2026[key] = t
  }
  totals2026['2026-11'] = { income: 3550, expenses: 2131 }
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0')
    const ref = totals2026[`2026-${mm}`] ?? totals2026['2026-11']
    months.push({
      month: `2025-${mm}`,
      income: Math.round(ref.income * 0.96),
      expenses: Math.round(ref.expenses * 0.95),
    })
  }
  return months
}
export function demoData(): AppState {
  return {
    month: '2026-11',
    recurringRules: [],
    // Two-year history: detailed 2026 rows (Jan–Oct generated above,
    // November is the exact pattern below) + 2025 totals only.
    previousYear: { year: 2025, months: previousYear2025() },
    transactions: [
      ...earlierMonths2026(),
      { id: 'tx-1', name: 'Paycheck', type: 'Income', amount: 3200, category: '', month: '2026-11', date: '01', currency: 'USD', exchange_rate: 1, payment_method: 'Bank Transfer' },
      { id: 'tx-2', name: 'Freelance work', type: 'Income', amount: 350, category: '', month: '2026-11', date: '12', currency: 'USD', exchange_rate: 1, payment_method: 'Bank Transfer' },
      { id: 'tx-3', name: 'Rent', type: 'Expense', amount: 1050, category: 'Housing', month: '2026-11', date: '03', currency: 'USD', exchange_rate: 1, payment_method: 'Bank Transfer' },
      { id: 'tx-4', name: 'Grocery shops', type: 'Expense', amount: 345.5, category: 'Groceries', month: '2026-11', date: '08', currency: 'USD', exchange_rate: 1, payment_method: 'Card' },
      { id: 'tx-5', name: 'Utility bills', type: 'Expense', amount: 162.23, category: 'Utilities', month: '2026-11', date: '10', currency: 'USD', exchange_rate: 1, payment_method: 'Bank Transfer' },
      { id: 'tx-6', name: 'Fuel and transit', type: 'Expense', amount: 160, category: 'Transport', month: '2026-11', date: '14', currency: 'USD', exchange_rate: 1, payment_method: 'Card' },
      { id: 'tx-7', name: 'Monthly subscriptions', type: 'Expense', amount: 319.27, category: 'Subscriptions', month: '2026-11', date: '16', currency: 'USD', exchange_rate: 1, payment_method: 'Card' },
      { id: 'tx-8', name: 'Personal spending', type: 'Expense', amount: 94, category: 'Personal', month: '2026-11', date: '18', currency: 'USD', exchange_rate: 1, payment_method: 'Cash' },
    ],
    budgets: [
      { id: 'b-1', name: 'Housing', amount: 1050 },
      { id: 'b-2', name: 'Groceries', amount: 400 },
      { id: 'b-3', name: 'Utilities', amount: 200 },
      { id: 'b-4', name: 'Transport', amount: 200 },
      { id: 'b-5', name: 'Subscriptions', amount: 320 },
      { id: 'b-6', name: 'Personal', amount: 120 },
    ],
    bills: [
      { id: 'bill-1', name: 'Rent', amount: 1050, dueDay: 3, category: 'Housing', paid: true },
      { id: 'bill-2', name: 'Electric bill', amount: 162.23, dueDay: 10, category: 'Utilities', paid: false },
      { id: 'bill-3', name: 'Internet', amount: 79.99, dueDay: 15, category: 'Utilities', paid: false },
      { id: 'bill-4', name: 'Phone', amount: 65, dueDay: 20, category: 'Utilities', paid: false },
      { id: 'bill-5', name: 'Gym membership', amount: 29.99, dueDay: 25, category: 'Personal', paid: false },
      { id: 'bill-6', name: 'Water bill', amount: 48, dueDay: 28, category: 'Utilities', paid: false },
    ],
    subscriptions: [
      { id: 'sub-1', name: 'Internet', amount: 79.99, cycle: 'Monthly', category: 'Utilities' },
      { id: 'sub-2', name: 'Phone plan', amount: 65, cycle: 'Monthly', category: 'Utilities' },
      { id: 'sub-3', name: 'Netflix', amount: 15.49, cycle: 'Monthly', category: 'Entertainment' },
      { id: 'sub-4', name: 'Spotify', amount: 11.99, cycle: 'Monthly', category: 'Entertainment' },
      { id: 'sub-5', name: 'Gym', amount: 29.99, cycle: 'Monthly', category: 'Health' },
      { id: 'sub-6', name: 'Cloud storage', amount: 9.99, cycle: 'Monthly', category: 'Software' },
      { id: 'sub-7', name: 'Streaming bundle', amount: 24.99, cycle: 'Monthly', category: 'Entertainment' },
      { id: 'sub-8', name: 'Software tools', amount: 19.99, cycle: 'Monthly', category: 'Software' },
      { id: 'sub-9', name: 'Meal kit', amount: 49.99, cycle: 'Monthly', category: 'Food' },
      { id: 'sub-10', name: 'Magazine', amount: 11.85, cycle: 'Monthly', category: 'Personal' },
    ],
    debts: [
      { id: 'debt-1', name: 'Auto loan', remaining: 9500, target: 14000, interestRate: 5.9 },
      { id: 'debt-2', name: 'Credit card', remaining: 4000, target: 5200, interestRate: 19.9 },
    ],
    goals: [
      { id: 'goal-1', name: 'Emergency fund', saved: 2000, target: 5000 },
      { id: 'goal-2', name: 'Vacation', saved: 570, target: 2500 },
      { id: 'goal-3', name: 'Home upgrades', saved: 200, target: 1500 },
    ],
    assets: [
      { id: 'asset-1', name: 'Home equity value', amount: 58000, kind: 'Asset' },
      { id: 'asset-2', name: 'Investments', amount: 9970, kind: 'Asset' },
      { id: 'asset-3', name: 'Cash and savings', amount: 3900, kind: 'Asset' },
      { id: 'asset-4', name: 'Other liabilities', amount: 0, kind: 'Liability' },
    ],
    meals: [
      { id: 'meal-1', day: '05', slot: 'Dinner', name: 'Lemon chicken and rice' },
      { id: 'meal-2', day: '06', slot: 'Dinner', name: 'Black bean tacos' },
      { id: 'meal-3', day: '07', slot: 'Lunch', name: 'Roasted vegetable wraps' },
      { id: 'meal-4', day: '08', slot: 'Breakfast', name: 'Oats and berries' },
      { id: 'meal-5', day: '09', slot: 'Dinner', name: 'Pasta with tomato sauce' },
    ],
    groceries: [
      { id: 'g-1', name: 'Chicken breast', qty: 1, amount: 9, bought: false },
      { id: 'g-2', name: 'Brown rice', qty: 1, amount: 3.5, bought: false },
      { id: 'g-3', name: 'Vegetables', qty: 4, amount: 12, bought: false },
      { id: 'g-4', name: 'Eggs (dozen)', qty: 2, amount: 7.2, bought: false },
      { id: 'g-5', name: 'Milk', qty: 2, amount: 6.4, bought: false },
      { id: 'g-6', name: 'Bread', qty: 2, amount: 5, bought: false },
      { id: 'g-7', name: 'Fruit', qty: 3, amount: 10.5, bought: false },
      { id: 'g-8', name: 'Oats', qty: 1, amount: 4.5, bought: false },
      { id: 'g-9', name: 'Pasta and sauce', qty: 2, amount: 8, bought: false },
      { id: 'g-10', name: 'Snacks', qty: 1, amount: 35, bought: false },
    ],
    // 52-week challenge: week n saves $n. 1+2+…+52 = $1,378.
    // First 20 weeks are marked done in the demo.
    challengeWeeks: Array.from({ length: 52 }, (_, i) => ({
      week: i + 1,
      amount: i + 1,
      done: i < 20,
    })),
    settings: { language: 'en', billAlertDays: 7, currency: 'USD', colorScheme: 'teal-gold', font: 'system' },
  }
}
