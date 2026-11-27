// New-features test harness: delete undo, recurring transactions,
// JSON backup/restore, two-year history, YoY inflation + CPI + forecast.
// Run: esbuild tests/new-features-tests.ts --bundle --format=esm --platform=node
//        --outfile=/tmp/new-features-tests.mjs && node /tmp/new-features-tests.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { demoData } from '../src/data/demoData'
import {
  totalIncome, totalExpenses, netAmount, savingsRate, inMonth,
} from '../src/utils/calculations'
import { buildBackup, parseBackup } from '../src/utils/backup'
import {
  dueOccurrences, isRuleDue, sanitizeRecurringRule,
} from '../src/utils/recurring'
import {
  detailedMonthlyTotals, forecastNext12, overallYoYExpense,
  projectedIncrement, recentAverage, shiftMonth, yoyExpenseForMonth,
} from '../src/utils/forecast'
import { pickCpi } from '../src/state/inflation'
import { t, translations, LANGS } from '../src/i18n/translations'
import {
  isValidMonth, sanitizeAmount, sanitizeDay, safeInt, safeMoney,
  safeNonNegative, safeNumber, safeString,
} from '../src/utils/validation'
import { CURRENCIES, formatCurrency, hasRate, isSupportedCurrency, setLiveRates } from '../src/data/currencies'
import { COLOR_SCHEMES, isColorScheme } from '../src/data/colorSchemes'
import { uid } from '../src/utils/format'
import type { AppState, RecurringRule, Transaction } from '../src/types'

const ESBUILD = '/home/hatch/workspace/monthly-budget-planner/app/node_modules/.bin/esbuild'
function stripTs(tsCode: string): string {
  const tmp = '/tmp/strip-ts-input3.ts'
  writeFileSync(tmp, tsCode)
  return execFileSync(ESBUILD, [tmp], { encoding: 'utf8' })
}

let pass = 0, fail = 0
const findings: string[] = []
function check(name: string, cond: boolean, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${name}`) }
  else { fail++; findings.push(`${name} ${detail}`); console.log(`  FAIL  ${name} ${detail}`) }
}

const tx = (o: Partial<Transaction>): Transaction => ({
  id: 't', name: 'X', type: 'Expense', amount: 10, category: 'Food',
  date: '01', month: '2026-11', currency: 'USD', exchange_rate: 1,
  payment_method: 'Cash', ...o,
} as Transaction)
const rule = (o: Partial<RecurringRule>): RecurringRule => ({
  id: 'r1', name: 'Rent', type: 'Expense', amount: 1050, category: 'Housing',
  dayOfMonth: 3, startMonth: '2026-11', currency: 'USD', exchange_rate: 1,
  payment_method: 'Bank Transfer', ...o,
} as RecurringRule)

// --- Extract the real reducer from store.tsx (same technique as the
// older harnesses), with the extra helper this reducer now uses. ---
function extractReducer(): (state: AppState, action: any) => AppState {
  const src = readFileSync(`${process.cwd()}/src/state/store.tsx`, 'utf8')
  function grab(name: string): string {
    const i = src.indexOf(`function ${name}`)
    if (i < 0) throw new Error('extract failed ' + name)
    const open = src.indexOf('{', i)
    let depth = 0
    for (let j = open; j < src.length; j++) {
      if (src[j] === '{') depth++
      if (src[j] === '}') { depth--; if (depth === 0) return src.slice(i, j + 1) }
    }
    throw new Error('extract failed')
  }
  const closureSrc = stripTs(
    [grab('isObject'), grab('validList'), grab('sanitizeTransaction'),
     grab('sanitizeBill'), grab('sanitizeSubscription'), grab('sanitizeDebt'),
     grab('sanitizeGoal'), grab('sanitizeGrocery'), grab('reducer')].join('\n'),
  )
  return new Function(
    'demoData', 'isValidMonth', 'isSupportedCurrency', 'LANGUAGE_CODES', 'PAYMENT_METHODS',
    'sanitizeAmount', 'sanitizeDay', 'safeInt', 'safeMoney', 'safeNonNegative',
    'safeNumber', 'safeString', 'uid', 'sanitizeRecurringRule',
    `${closureSrc}; return reducer;`,
  )(demoData, isValidMonth, isSupportedCurrency, new Set(LANGS.map((l) => l.code)),
    new Set(['Cash', 'Card', 'Bank Transfer']), sanitizeAmount, sanitizeDay,
    safeInt, safeMoney, safeNonNegative, safeNumber, safeString, uid,
    sanitizeRecurringRule)
}

const reducer = extractReducer()

console.log('\n== 1. DEMO TOTALS UNCHANGED (Nov 2026) ==')
{
  const d = demoData()
  const nov = inMonth(d.transactions, '2026-11')
  check('Nov income = 3550', totalIncome(nov) === 3550, `got ${totalIncome(nov)}`)
  check('Nov expenses = 2131', totalExpenses(nov) === 2131, `got ${totalExpenses(nov)}`)
  check('Nov net = 1419', netAmount(nov) === 1419, `got ${netAmount(nov)}`)
  check('Nov savings rate = 39.97%', Math.abs(savingsRate(nov) - 39.97) < 0.01, `got ${savingsRate(nov)}`)
  check('no recurring rules in demo', d.recurringRules.length === 0)
  const oct = inMonth(d.transactions, '2026-10')
  check('Oct 2026 income = 3400 (matches Analytics demo month)', totalIncome(oct) === 3400, `got ${totalIncome(oct)}`)
  check('Oct 2026 expenses = 1985', totalExpenses(oct) === 1985, `got ${totalExpenses(oct)}`)
  check('detailed months Jan-Nov 2026 present', detailedMonthlyTotals(d.transactions).length === 11)
  check('previous year has 12 months', d.previousYear.year === 2025 && d.previousYear.months.length === 12)
  const nov25 = d.previousYear.months.find((m) => m.month === '2025-11')!
  check('Nov 2025 totals lower than Nov 2026', nov25.income < 3550 && nov25.expenses < 2131, JSON.stringify(nov25))
}

console.log('\n== 2. DELETE UNDO (reducer) ==')
{
  const d = demoData()
  const deleted = d.transactions[2] // Jan rent, 'tx-2026-1-3'
  const afterDelete = reducer(d, { type: 'DELETE_TRANSACTION', id: deleted.id })
  check('delete removes the row', !afterDelete.transactions.some((t) => t.id === deleted.id))
  check('delete keeps other rows', afterDelete.transactions.length === d.transactions.length - 1)
  const restored = reducer(afterDelete, { type: 'RESTORE_TRANSACTION', tx: deleted, index: 2 })
  // Compare field-by-field: JSON.stringify would also differ on key
  // order (sanitised rows list date before month), which is not a
  // real difference.
  const sameTx = (a: Transaction, b: Transaction) =>
    (Object.keys({ ...a, ...b }) as (keyof Transaction)[]).every((k) => a[k] === b[k])
  check('undo restores exact transaction', sameTx(restored.transactions[2], deleted))
  check('undo restores at original position', restored.transactions[2].id === deleted.id)
  check('undo restores full list length', restored.transactions.length === d.transactions.length)
  const doubleUndo = reducer(restored, { type: 'RESTORE_TRANSACTION', tx: deleted, index: 2 })
  check('double undo is a no-op', doubleUndo.transactions.length === d.transactions.length)
  const badRestore = reducer(afterDelete, { type: 'RESTORE_TRANSACTION', tx: tx({ amount: NaN }), index: 0 })
  check('corrupt restore payload rejected', badRestore.transactions.length === afterDelete.transactions.length)
  const outOfRange = reducer(afterDelete, { type: 'RESTORE_TRANSACTION', tx: deleted, index: 9999 })
  check('out-of-range index clamps to end', outOfRange.transactions[outOfRange.transactions.length - 1].id === deleted.id)
}

console.log('\n== 3. RECURRING TRANSACTIONS ==')
{
  const d = demoData()
  const r = rule({})
  const added = reducer(d, { type: 'ADD_RECURRING_RULE', rule: r })
  check('rule added', added.recurringRules.length === 1 && added.recurringRules[0].id === 'r1')
  const bad = reducer(d, { type: 'ADD_RECURRING_RULE', rule: rule({ amount: -5 }) })
  check('rule with negative amount rejected', bad.recurringRules.length === 0)
  const badDay = reducer(d, { type: 'ADD_RECURRING_RULE', rule: rule({ dayOfMonth: 0 }) })
  check('rule with day 0 rejected', badDay.recurringRules.length === 0)
  const badRange = reducer(d, { type: 'ADD_RECURRING_RULE', rule: rule({ startMonth: '2026-11', endMonth: '2026-10' }) })
  check('rule with end before start rejected', badRange.recurringRules.length === 0)
  const removed = reducer(added, { type: 'DELETE_RECURRING_RULE', id: 'r1' })
  check('rule deleted', removed.recurringRules.length === 0)

  // Generation: idempotent, respects limits, clamps day 31 -> Feb 28.
  const nov = dueOccurrences([r], d.transactions, '2026-11')
  check('one occurrence generated for Nov', nov.length === 1 && nov[0].id === 'rec-r1-2026-11')
  check('generated row carries rule id', nov[0].recurringRuleId === 'r1')
  const again = dueOccurrences([r], [...d.transactions, ...nov], '2026-11')
  check('second generation creates no duplicate', again.length === 0)
  const dec = dueOccurrences([r], d.transactions, '2026-12')
  check('next month also due (no end)', dec.length === 1)
  const ended = dueOccurrences([rule({ endMonth: '2026-11' })], d.transactions, '2026-12')
  check('end month respected', ended.length === 0)
  const limited = dueOccurrences([rule({ occurrences: 1 })], d.transactions, '2026-12')
  check('occurrence count respected', limited.length === 0)
  const early = dueOccurrences([rule({ startMonth: '2027-01' })], d.transactions, '2026-12')
  check('not generated before start month', early.length === 0)
  const feb = dueOccurrences([rule({ dayOfMonth: 31, startMonth: '2027-02' })], [], '2027-02')
  check('day 31 clamps to Feb 28', feb.length === 1 && feb[0].date === '28', `got ${feb[0]?.date}`)
  check('isRuleDue false before start', !isRuleDue(r, '2026-10'))
  check('sanitizeRecurringRule rejects garbage', sanitizeRecurringRule({ amount: 'x' }) === null)
}

console.log('\n== 4. JSON BACKUP / RESTORE ==')
{
  const d = demoData()
  const json = buildBackup(d)
  const parsed = JSON.parse(json)
  check('backup version is 1', parsed.version === 1)
  check('backup carries recurring rules + settings', Array.isArray(parsed.state.recurringRules) && parsed.state.settings.currency === 'USD')
  check('backup carries previous-year history', parsed.state.previousYear.months.length === 12)
  const roundTrip = parseBackup(json)
  check('own backup parses', roundTrip.ok === true)
  if (roundTrip.ok) {
    check('round trip keeps Nov totals', totalIncome(inMonth(roundTrip.state.transactions, '2026-11')) === 3550)
    check('round trip keeps history', roundTrip.state.previousYear.months.length === 12)
  }
  check('corrupt JSON rejected', parseBackup('{not json').ok === false)
  check('empty file rejected', parseBackup('').ok === false)
  check('wrong version rejected', parseBackup(JSON.stringify({ ...parsed, version: 99 })).ok === false)
  check('missing state rejected', parseBackup(JSON.stringify({ version: 1 })).ok === false)
  check('transactions not an array rejected', parseBackup(JSON.stringify({ version: 1, state: { ...parsed.state, transactions: 'x' } })).ok === false)
  check('bad transaction row rejects whole file', parseBackup(JSON.stringify({ version: 1, state: { ...parsed.state, transactions: [{ id: 'x', name: 'bad', type: 'Expense', category: 'Food', date: '01', month: '2026-11' }] } })).ok === false)
  check('duplicate ids rejected', parseBackup(JSON.stringify({ version: 1, state: { ...parsed.state, transactions: [parsed.state.transactions[0], parsed.state.transactions[0]] } })).ok === false)
  // A rejected import must leave state untouched: the reducer's
  // RESTORE_STATE only runs on a validated payload, so here we check
  // parseBackup alone never mutates its input.
  const before = JSON.stringify(d)
  parseBackup('{bad')
  check('failed parse leaves input untouched', JSON.stringify(d) === before)
  const restored = reducer({ ...d, transactions: [] }, { type: 'RESTORE_STATE', state: (parseBackup(json) as { ok: true; state: AppState }).state })
  check('RESTORE_STATE replaces state', restored.transactions.length === d.transactions.length)
  const hostile = reducer(d, { type: 'RESTORE_STATE', state: { transactions: 'nope' } as unknown as AppState })
  check('hostile RESTORE_STATE payload ignored', hostile.transactions.length === d.transactions.length)
}

console.log('\n== 5. HISTORY / YoY / FORECAST ==')
{
  const d = demoData()
  const detailed = detailedMonthlyTotals(d.transactions)
  const novYoy = yoyExpenseForMonth(2131, 2024)
  console.log(`  INFO  Nov 2026 vs Nov 2025 expenses YoY = ${novYoy?.toFixed(2)}%`)
  check('Nov YoY expenses ≈ 5.29%', novYoy !== null && Math.abs(novYoy - 5.29) < 0.05, `got ${novYoy}`)
  const overall = overallYoYExpense(detailed, d.previousYear.months)
  console.log(`  INFO  overall YoY expenses (Jan-Nov, like-for-like) = ${overall?.toFixed(2)}%`)
  check('overall YoY is a finite number near 5%', overall !== null && overall > 3 && overall < 7, `got ${overall}`)
  check('YoY null on zero base', yoyExpenseForMonth(100, 0) === null)
  check('shiftMonth works', shiftMonth('2026-11', 1) === '2026-12' && shiftMonth('2026-11', 2) === '2027-01' && shiftMonth('2027-01', -12) === '2026-01')
  check('projectedIncrement: CPI 3 + own 5 -> 4', projectedIncrement(3, 5) === 4)
  check('projectedIncrement: CPI 3, no own -> 3', projectedIncrement(3, null) === 3)
  check('projectedIncrement: no CPI -> own', projectedIncrement(null, 5) === 5)
  check('projectedIncrement: neither -> 0', projectedIncrement(null, null) === 0)
  const avg = recentAverage(d.transactions, '2026-11', 3)
  console.log(`  INFO  recent 3-month avg income $${avg.income}, expenses $${avg.expenses} (${avg.monthsUsed.join(', ')})`)
  check('recent average uses Sep-Nov 2026', avg.monthsUsed.join(',') === '2026-09,2026-10,2026-11')
  const inc = projectedIncrement(2.9, overall)
  const rows = forecastNext12(d, inc)
  check('forecast has 12 rows Dec 2026-Nov 2027', rows.length === 12 && rows[0].month === '2026-12' && rows[11].month === '2027-11')
  const expectedNext = Math.round(avg.expenses * (1 + inc / 100) * 100) / 100
  check('next-month forecast = recent avg x (1 + increment)', rows[0].expenses === expectedNext, `got ${rows[0].expenses}, expected ${expectedNext}`)
  check('Dec 2026 forecast has last-year comparison (Dec 2025 totals)', rows[0].vsLastYearExpensesPct !== null)
  check('Jan 2027 forecast compares vs Jan 2026 detail', rows[1].vsLastYearExpensesPct !== null)
  const yearExp = rows.reduce((s, r) => s + r.expenses, 0)
  check('year-end expenses = 12 x monthly projection', Math.abs(yearExp - expectedNext * 12) < 0.02, `got ${yearExp}`)
}

console.log('\n== 6. WORLD BANK CPI PARSING ==')
{
  const good = pickCpi([{}, [{ value: 2.9, date: '2024' }, { value: 4.1, date: '2023' }]])
  check('picks most recent non-null CPI', good?.cpiPct === 2.9 && good?.cpiYear === 2024, JSON.stringify(good))
  const withNull = pickCpi([{}, [{ value: null, date: '2025' }, { value: 2.9, date: '2024' }]])
  check('skips null newest value', withNull?.cpiPct === 2.9 && withNull?.cpiYear === 2024)
  check('all-null -> null', pickCpi([{}, [{ value: null, date: '2025' }]]) === null)
  check('garbage -> null', pickCpi('nope') === null && pickCpi([{}]) === null)
  check('string value rejected', pickCpi([{}, [{ value: '2.9', date: '2024' }]]) === null)
}

console.log('\n== 7. I18N: NEW KEYS IN ALL 11 LANGUAGES ==')
{
  const keys = ['undo', 'transactionDeleted', 'recurring', 'addRecurring', 'startMonth', 'endMonth', 'occurrences', 'unlimited', 'dayOfMonth', 'backup', 'exportBackup', 'importBackup', 'backupInvalid', 'backupImported', 'backupExported', 'noRecurring', 'recurringNote', 'backupNote', 'history', 'currentYearDetailed', 'previousYearTotals', 'totalsOnlyNote', 'selectMonth', 'monthlyTotals', 'forecast', 'forecastMethod', 'projectedIncrement', 'yearEndTotal', 'vsLastYear', 'cpiSource', 'ownTrendSource', 'yoyExpense', 'projectedIncome', 'projectedExpenses', 'projectedNet', 'recentAverage'] as const
  let missing = 0
  for (const l of LANGS) {
    for (const k of keys) {
      if (!translations[l.code]?.[k]) { missing++; console.log(`  FAIL  missing ${l.code}.${k}`) }
    }
  }
  check('all new keys present in all 11 languages', missing === 0, `${missing} missing`)
  check('t() falls back to English for unknown key', t('fr', 'noSuchKey' as never) === 'noSuchKey')
}

console.log('\n== 7. ALL-WORLD CURRENCIES + COLOUR SCHEMES ==')
{
  check('154 circulating fiat currencies listed', CURRENCIES.length === 154, `got ${CURRENCIES.length}`)
  check('currency codes unique, labels non-empty', (() => {
    const codes = CURRENCIES.map((c) => c.code)
    return new Set(codes).size === codes.length && CURRENCIES.every((c) => c.label.trim().length > 0)
  })())
  check('no funds/metal/supranational codes listed', !CURRENCIES.some((c) => ['XAU', 'XAG', 'XPT', 'XDR', 'CLF', 'BOV', 'VED', 'XXX'].includes(c.code)))
  // Live exotic rates (as er-api returns them) are accepted.
  setLiveRates({ ZMW: 20.816284, MGA: 4580.973134, VUV: 121.965913, KHR: 4067.555337 } as any)
  check('exotic live rates accepted (ZMW/MGA/VUV/KHR)', hasRate('ZMW') && hasRate('MGA') && hasRate('VUV') && hasRate('KHR'))
  check('formatCurrency uses live exotic rate', formatCurrency(10, 'ZMW').includes('208.16'), formatCurrency(10, 'ZMW'))
  // No rate at all: shown in USD, never NaN/crash/meaningless 1:1.
  setLiveRates({})
  check('no rate -> hasRate false for unfetched currency', !hasRate('ZMW'))
  check('no rate -> amount shown in USD', formatCurrency(100, 'ZMW') === '$100.00', formatCurrency(100, 'ZMW'))
  check('no rate -> USD itself always has a rate', hasRate('USD'))
  check('fixed pegs cover the two codes er-api never returns (SVC/KPW)', hasRate('SVC') && hasRate('KPW') && formatCurrency(1, 'SVC').includes('8.75'), formatCurrency(1, 'SVC'))
  // Decimal handling through the real formatter.
  setLiveRates({ JPY: 149, KWD: 0.31198 } as any)
  check('JPY formats with 0 decimals', formatCurrency(100, 'JPY') === '¥14,900', formatCurrency(100, 'JPY'))
  check('KWD formats with 3 decimals', /\.312$/.test(formatCurrency(1, 'KWD')), formatCurrency(1, 'KWD'))
  setLiveRates(null)
  // Colour schemes.
  check('6 colour schemes listed', COLOR_SCHEMES.length === 6, `got ${COLOR_SCHEMES.length}`)
  check('isColorScheme accepts all 6, rejects garbage', COLOR_SCHEMES.every((s) => isColorScheme(s.id)) && !isColorScheme('neon') && !isColorScheme(''))
  check('backup round-trips the colour scheme', (() => {
    const st = demoData()
    st.settings.colorScheme = 'ocean'
    const parsed = parseBackup(buildBackup(st))
    return parsed.ok && parsed.state.settings.colorScheme === 'ocean'
  })())
  check('backup with unknown scheme falls back to teal-gold', (() => {
    const st = demoData()
    const raw = JSON.parse(buildBackup(st)) as any
    raw.state.settings.colorScheme = 'neon'
    const parsed = parseBackup(JSON.stringify(raw))
    return parsed.ok && parsed.state.settings.colorScheme === 'teal-gold'
  })())
  check('new i18n keys present in all 11 languages', (() => {
    const keys = ['searchCurrencies', 'noCurrencyMatch', 'rateUnavailableUsd', 'colorScheme'] as const
    return LANGS.every((l) => keys.every((k) => !!translations[l.code]?.[k]))
  })())
}

console.log('\n== SUMMARY ==')
console.log(`PASS: ${pass}  FAIL: ${fail}`)
if (findings.length) { console.log('\nFINDINGS:'); findings.forEach((f) => console.log(' - ' + f)) }
process.exit(fail ? 1 : 0)
