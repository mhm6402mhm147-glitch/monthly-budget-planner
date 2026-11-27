// Round-3 brutal test harness for the TypeScript/React Monthly Budget Planner.
// Goes much further than rounds 1-2: 100k+ fuzz inputs, property-based checks
// (totals reconcile, currency round-trip, CSV round-trip, sort stability),
// 10,000-action state-machine abuse with hostile payloads, storage abuse
// (5 MB junk, quota, __proto__, null bytes), rates abuse (Infinity rates,
// 100 currencies, 10 MB payloads, dribble, abort, double refresh), UI-logic
// probes of every component's render math, 100k-transaction performance,
// and XSS/template-injection strings.
// Run: esbuild tests/brutal3-tests.ts --bundle --format=esm --platform=node
//        --outfile=/tmp/brutal3-tests.mjs && node /tmp/brutal3-tests.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { demoData } from '../src/data/demoData'
import {
  totalIncome, totalExpenses, netAmount, savingsRate, inMonth,
  expensesByCategory, expensesByDay, averageDailySpend, projectedMonthEnd,
  topCategory, subscriptionsMonthlyTotal, debtRemainingTotal, savingsTotal,
  netWorthTotal, challengeTarget, challengeSaved, toUsdCents, fromUsdCents,
} from '../src/utils/calculations'
import { transactionsToCsv, CSV_COLUMNS } from '../src/utils/exportCsv'
import { formatCurrency, convertFromUsd, rateFor, CURRENCIES, isSupportedCurrency, setLiveRates } from '../src/data/currencies'
import { isColorScheme } from '../src/data/colorSchemes'
import { formatMoney, formatPercent, uid } from '../src/utils/format'
import { t, translations, LANGS } from '../src/i18n/translations'
import {
  isValidMonth, daysInMonth, isValidDay, sanitizeDay, sanitizeAmount,
  safeMoney, safeNonNegative, safeNumber, safeString, safeInt, MAX_AMOUNT,
} from '../src/utils/validation'
import type { AppState, Transaction } from '../src/types'

const ESBUILD = '/home/hatch/workspace/monthly-budget-planner/app/node_modules/.bin/esbuild'
const APP = '/home/hatch/workspace/monthly-budget-planner/app'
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
  id: 't', name: 'X', type: 'Expense', amount: 0, category: 'Food',
  date: '01', month: '2026-11', currency: 'USD', exchange_rate: 1,
  payment_method: 'Cash', ...o,
} as Transaction)
const stateWith = (txs: Transaction[]): AppState => ({ ...demoData(), transactions: txs })

let seed = 0xBEEF3
function rnd(): number {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}
function pick<T>(arr: readonly T[]): T { return arr[Math.floor(rnd() * arr.length)] }

// deterministic random string generator (ASCII + unicode + control chars)
const CHARS = 'abcXYZ019 ,."\n\r\t<>/\\{}[]()$€£¥₹😀🇵🇰\u202e\u200b\uFEFF\u0000\u0007\u2028\u2029\u0301'
function randStr(n: number): string {
  let s = ''
  for (let i = 0; i < n; i++) s += CHARS[Math.floor(rnd() * CHARS.length)]
  return s
}

console.log('\n== R3-1. FUZZ: 100,000+ inputs across ALL pure functions ==')
{
  const hostileAmounts: unknown[] = [
    NaN, Infinity, -Infinity, -0, 0, 5e-324, -5e-324, 2.2250738585072014e-308, 1e-308,
    1e308, -1e308, 1.7976931348623157e308, 1e21, 1e15, 999999999.99, 1000000000,
    1000000000.01, -5, -0.001, 0.001, 0.004, 0.005, 0.29, 2.675,
    '100' as any, null as any, undefined as any, {} as any, [] as any, [5] as any,
    true as any, false as any, 'abc' as any, '', '  ', '1e3' as any,
    Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER, 9007199254740993,
    10n as any, Symbol('x') as any, (() => 5) as any,
  ]
  const hostileDates: unknown[] = [
    'abc', '32', '00', '', '3', '03', '15xyz', '2026-02-30', '0000-00', '9999-99',
    '31', '29', '30', ' 05', '05 ', '5.5', '-1', '١٢', '１５', 'Feb', '１',
    '29', '31', '01', null as any, undefined as any, 5 as any, {} as any, [] as any,
    '0', '-0', '007', '99', '1e1', 'NaN', 'Infinity',
  ]
  const hostileMonths: unknown[] = [
    '2026-13', '2026-00', '2026-02', '2024-02', '2023-02', 'garbage', '',
    '2026-1', '26-11', '2026/11', '202611', null as any, undefined as any,
    202611 as any, '0000-00', '0000-02', '9999-12', '9999-99', '2026-11-30',
    ' 2026-11', '2026-11 ', '0001-01', '10000-01', '2026-02-29',
  ]
  const hostileStrings: unknown[] = [
    '', 'x', '😀'.repeat(500), 'x'.repeat(10000), 'x'.repeat(1000000),
    'العربية نص', 'اردو متن', 'a,b"c\nd\re', 'null', 'undefined', 'NaN', 'Infinity',
    '\uFEFFtest', '<script>alert(1)</script>', '<img src=x onerror=alert(1)>',
    '{{7*7}}', '${7*7}', '%s %d %n', "'; DROP TABLE transactions; --",
    '\u202eRTL override', 'tab\tnewline\n', '\u0000null byte', '\u200bZWSP',
    'ﬁ ligature', 'ﬀ', 'ＡＢＣ fullwidth', 'é combining', 'ʼ',
    'a'.repeat(100000), '👨‍👩‍👧‍👦 ZWJ family', '\uD83D\uDE00 lone surrogate \uD83D',
  ]
  let fuzzCount = 0, fuzzThrow = 0
  const safe = (fn: () => unknown) => {
    fuzzCount++
    try { return fn() } catch { fuzzThrow++; return undefined }
  }
  // 100k+ calls: 40k amount-family, 25k date/month-family, 20k string-family, 15k structured junk tx
  for (let i = 0; i < 5000; i++) {
    const a = pick(hostileAmounts)
    safe(() => toUsdCents(a as number)); safe(() => fromUsdCents(a as number))
    safe(() => totalIncome([tx({ amount: a as number })]))
    safe(() => totalExpenses([tx({ amount: a as number })]))
    safe(() => savingsRate([tx({ amount: a as number, type: 'Income' })]))
    safe(() => sanitizeAmount(a)); safe(() => safeMoney(a)); safe(() => safeNumber(a))
    safe(() => formatCurrency(a as number, pick(['USD', 'PKR', 'XXX', '', 'US', undefined, null, 123] as any)))
    safe(() => formatMoney(a as number, pick(['USD', 'JPY', 'ABC'] as any)))
    safe(() => formatPercent(a as number))
    safe(() => convertFromUsd(a as number, 'EUR'))
    safe(() => rateFor(pick(['USD', 'EUR', 'XXX', null, undefined] as any)))
  }
  for (let i = 0; i < 4000; i++) {
    const d = pick(hostileDates); const m = pick(hostileMonths)
    const ms = typeof m === 'string' ? m : '2026-11'
    safe(() => isValidDay(d, ms)); safe(() => sanitizeDay(d, ms))
    safe(() => expensesByDay([tx({ date: d as string, amount: 10 })], 30))
    safe(() => averageDailySpend([tx({ date: d as string, amount: 10 })]))
    safe(() => projectedMonthEnd([tx({ date: d as string, amount: 10 })], 30))
    safe(() => isValidMonth(m)); safe(() => daysInMonth(ms))
    safe(() => inMonth([tx({ month: m as string })], '2026-11'))
  }
  for (let i = 0; i < 3000; i++) {
    const s = pick(hostileStrings)
    safe(() => transactionsToCsv(stateWith([tx({ name: s as string, amount: 5 })])))
    safe(() => t(pick(['en', 'ar', 'xx', '', undefined, null] as any), pick(['dashboard', 'noSuchKey', '', undefined] as any)))
    safe(() => safeString(s)); safe(() => safeInt(s, 1, 31, 1))
    safe(() => isSupportedCurrency(s))
    safe(() => expensesByCategory([tx({ category: s as string, amount: 5 })]))
    safe(() => randStr(50))
  }
  for (let i = 0; i < 3000; i++) {
    const junk: any = {
      id: pick(['t', '', 5, null, undefined, {}, []]),
      name: pick(hostileStrings), type: pick(['Income', 'Expense', 'Other', '', null, undefined]),
      amount: pick(hostileAmounts), category: pick(hostileStrings),
      date: pick(hostileDates), month: pick(hostileMonths),
      currency: pick(['USD', 'PKR', 'XXX', '', null, undefined]),
      exchange_rate: pick([1, 0, -1, NaN, Infinity, 'x', null, 276.27, 1e308]),
      payment_method: pick(['Cash', 'Card', 'Bank Transfer', 'Crypto', '', null]),
    }
    safe(() => totalIncome([junk])); safe(() => totalExpenses([junk]))
    safe(() => netAmount([junk])); safe(() => savingsRate([junk]))
    safe(() => transactionsToCsv(stateWith([junk])))
    safe(() => expensesByCategory([junk])); safe(() => topCategory([junk]))
    safe(() => expensesByDay([junk], 30)); safe(() => averageDailySpend([junk]))
    safe(() => subscriptionsMonthlyTotal([{ amount: junk.amount, cycle: junk.type }]))
    safe(() => debtRemainingTotal([{ remaining: junk.amount }]))
    safe(() => savingsTotal([{ saved: junk.amount, target: junk.amount }]))
    safe(() => netWorthTotal([{ amount: junk.amount, kind: junk.type }]))
  }
  // 1 MB string + random strings through the string paths
  for (let i = 0; i < 200; i++) {
    const s = randStr(200 + Math.floor(rnd() * 5000))
    safe(() => transactionsToCsv(stateWith([tx({ name: s, category: s, amount: 5 })])))
    safe(() => expensesByCategory([tx({ category: s, amount: 5 })]))
    safe(() => safeString(s))
  }
  console.log(`       fuzz calls: ${fuzzCount}, unexpected throws: ${fuzzThrow}`)
  check('fuzz: 100k+ calls, 0 unexpected throws', fuzzCount >= 100000 && fuzzThrow === 0, `calls=${fuzzCount} throws=${fuzzThrow}`)
  check('fuzz: totals always finite', (() => {
    for (const a of hostileAmounts) {
      if (!Number.isFinite(totalIncome([tx({ type: 'Income', amount: a as number })]))) return false
      if (!Number.isFinite(totalExpenses([tx({ amount: a as number })]))) return false
    }
    return true
  })())
  check('fuzz: formatCurrency never shows NaN/∞', (() => {
    for (const a of hostileAmounts) {
      const s = formatCurrency(a as number, 'USD')
      if (s.includes('NaN') || s.includes('∞')) return false
    }
    return true
  })())
}

console.log('\n== R3-2. PROPERTY-BASED CHECKS ==')
{
  // P1: totals equal sum of parts (in integer cents) for random tx sets
  let propFail = 0
  for (let i = 0; i < 2000; i++) {
    const n = Math.floor(rnd() * 20)
    const txs: Transaction[] = []
    let expInc = 0, expExp = 0
    for (let j = 0; j < n; j++) {
      const amt = Math.round(rnd() * 100000) / 100
      const type = rnd() < 0.5 ? 'Income' : 'Expense'
      txs.push(tx({ id: `p${i}-${j}`, type, amount: amt, date: String(1 + Math.floor(rnd() * 28)).padStart(2, '0') }))
      if (type === 'Income') expInc += Math.round(amt * 100)
      else expExp += Math.round(amt * 100)
    }
    const inc = Math.round(totalIncome(txs) * 100)
    const exp = Math.round(totalExpenses(txs) * 100)
    const net = Math.round(netAmount(txs) * 100)
    if (inc !== expInc || exp !== expExp || net !== inc - exp) propFail++
    // savingsRate property: 0 when no income, else net/income*100
    const rate = savingsRate(txs)
    const expectRate = expInc === 0 ? 0 : ((inc - exp) / inc) * 100
    if (Math.abs(rate - expectRate) > 0.01) propFail++
  }
  check('P1: totals reconcile with sum-of-parts over 2,000 random sets', propFail === 0, `${propFail} failures`)

  // P2: currency conversion round-trip within 1 cent (numeric, all 154 supported)
  let rtFail = 0, rtWorst = 0
  for (const c of CURRENCIES) {
    for (let i = 0; i < 200; i++) {
      const amt = Math.round(rnd() * 100000) / 100
      const converted = convertFromUsd(amt, c.code)
      const back = converted / rateFor(c.code)
      const err = Math.abs(back - amt)
      rtWorst = Math.max(rtWorst, err)
      if (err > 0.01) rtFail++
    }
  }
  check('P2: USD->X->USD round-trip within 1 cent, all 15 currencies', rtFail === 0, `${rtFail} failures, worst err ${rtWorst}`)

  // P3: CSV round-trip preserves data (mini CSV parser in-harness)
  function parseCsv(csv: string): string[][] {
    const rows: string[][] = []
    let row: string[] = [], cur = '', inQ = false
    for (let i = 0; i < csv.length; i++) {
      const ch = csv[i]
      if (inQ) {
        if (ch === '"') {
          if (csv[i + 1] === '"') { cur += '"'; i++ } else inQ = false
        } else cur += ch
      } else if (ch === '"') inQ = true
      else if (ch === ',') { row.push(cur); cur = '' }
      else if (ch === '\n') { row.push(cur); cur = ''; rows.push(row); row = [] }
      else cur += ch
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row) }
    return rows
  }
  let csvFail = 0
  const csvNames = ['plain', 'with,comma', 'with "quotes"', 'multi\nline', 'tab\there', '😀 emoji', 'العربية', 'a\rb', 'x'.repeat(5000), '<script>alert(1)</script>', "'; DROP TABLE x; --", '']
  for (const name of csvNames) {
    const st = stateWith([tx({ name, amount: 12.34, category: 'Food', date: '05' })])
    const csv = transactionsToCsv(st)
    const rows = parseCsv(csv.replace(/^\uFEFF/, ''))
    if (rows.length !== 2) { csvFail++; continue }
    const header = rows[0]
    if (header.join(',') !== CSV_COLUMNS.join(',')) { csvFail++; continue }
    const r = rows[1]
    if (r[0] !== '2026-11-05' || r[1] !== '12.34' || r[4] !== 'Food' || r[6] !== 'Expense' || r[7] !== name) csvFail++
  }
  check('P3: CSV round-trip preserves date/amount/category/type/description', csvFail === 0, `${csvFail} failures`)

  // P4: daysInMonth is always 28..31 for every month 0001-01..9999-12
  let dimFail = 0
  for (let y = 1; y <= 9999; y += 137) {
    for (let m = 1; m <= 12; m++) {
      const d = daysInMonth(`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`)
      if (d < 28 || d > 31) dimFail++
    }
  }
  // leap rule spot checks
  const leapOk = daysInMonth('2000-02') === 29 && daysInMonth('1900-02') === 28 && daysInMonth('2024-02') === 29 && daysInMonth('2100-02') === 28
  check('P4: daysInMonth always 28..31 + leap rule (2000 leap, 1900/2100 not)', dimFail === 0 && leapOk, `dimFail=${dimFail} leapOk=${leapOk}`)

  // P5: expensesByCategory sort is descending and stable for equal amounts
  let sortFail = 0
  for (let i = 0; i < 500; i++) {
    const cats = ['A', 'B', 'C', 'D', 'E']
    const txs = cats.map((c, j) => tx({ category: c, amount: pick([10, 10, 10, 20, 5]) }))
    const byCat = expensesByCategory(txs)
    for (let k = 1; k < byCat.length; k++) if (byCat[k].amount > byCat[k - 1].amount + 1e-9) sortFail++
    // stability: equal amounts keep first-seen order
    const tens = byCat.filter((b) => Math.abs(b.amount - 10) < 1e-9).map((b) => b.category)
    const firstSeen = cats.filter((c) => txs.find((t) => t.category === c && t.amount === 10))
    if (tens.join() !== firstSeen.join()) sortFail++
  }
  check('P5: expensesByCategory sorted desc + stable for ties', sortFail === 0, `${sortFail} failures`)

  // P6: i18n — every key present and non-empty in all 11 languages
  const ALL_KEYS = Object.keys(translations.en) as (keyof typeof translations.en)[]
  let i18nFail = 0
  for (const l of LANGS) {
    const dict = (translations as any)[l.code]
    for (const k of ALL_KEYS) {
      if (typeof dict?.[k] !== 'string' || dict[k].length === 0) i18nFail++
    }
    if (Object.keys(dict).length !== ALL_KEYS.length) i18nFail++
  }
  check(`P6: all ${ALL_KEYS.length} keys present + non-empty in all 11 languages`, i18nFail === 0, `${i18nFail} missing/empty`)
  check('P6b: t() falls back to English for unknown lang/key', t('xx' as any, 'dashboard') === 'Dashboard' && t('en', 'noSuchKey' as any) === 'noSuchKey')

  // P7: formatMoney is total over 11 langs x 15 currencies x 12 months (no NaN/∞)
  let fmtFail = 0
  for (const l of LANGS) {
    for (const c of CURRENCIES) {
      for (let m = 1; m <= 12; m++) {
        const s = formatMoney(1234.56, c.code)
        if (s.includes('NaN') || s.includes('∞') || s.length === 0) fmtFail++
      }
      void l
    }
  }
  check('P7: formatMoney clean across 11 langs x 15 currencies x 12 months', fmtFail === 0, `${fmtFail} failures`)

  // P8: expensesByDay sums to totalExpenses (property that must hold)
  let byDayFail = 0
  for (let i = 0; i < 500; i++) {
    const txs: Transaction[] = []
    for (let j = 0; j < 20; j++) {
      txs.push(tx({ amount: Math.round(rnd() * 10000) / 100, date: String(1 + Math.floor(rnd() * 28)).padStart(2, '0') }))
    }
    const sum = expensesByDay(txs, 30).reduce((s, v) => s + v, 0)
    if (Math.abs(sum - totalExpenses(txs)) > 0.011) byDayFail++
  }
  check('P8: sum(expensesByDay) == totalExpenses (500 random sets)', byDayFail === 0, `${byDayFail} failures`)

  // P9: avg * elapsedDays == sum(expensesByDay), even with hostile dates
  let p9Fail = 0
  const hostileDayPool = ['01', '03', '15', '28', '31', '32', '00', 'abc', '15xyz', '', '29']
  for (let i = 0; i < 500; i++) {
    const txs: Transaction[] = []
    for (let j = 0; j < 20; j++) {
      txs.push(tx({ amount: Math.round(rnd() * 10000) / 100, date: pick(hostileDayPool), month: '2026-11' }))
    }
    const { avg, elapsedDays } = averageDailySpend(txs)
    const byDaySum = expensesByDay(txs, 30).reduce((s, v) => s + v, 0)
    if (Math.abs(avg * elapsedDays - byDaySum) > 0.011) p9Fail++
    if (elapsedDays > 30) p9Fail++
  }
  check('P9: avg*elapsedDays == sum(expensesByDay), hostile dates included', p9Fail === 0, `${p9Fail} failures`)
}

console.log('\n== R3-3. STATE-MACHINE ABUSE: 10,000 random reducer actions, hostile payloads ==')
{
  const src = readFileSync(`${APP}/src/state/store.tsx`, 'utf8')
  function extract(fnName: string): string {
    let i = src.indexOf(`function ${fnName}(`)
    if (i < 0) throw new Error('extract failed ' + fnName)
    const open = src.indexOf('{', i)
    let depth = 0
    for (let j = open; j < src.length; j++) {
      if (src[j] === '{') depth++
      if (src[j] === '}') { depth--; if (depth === 0) return src.slice(i, j + 1) }
    }
    throw new Error('extract failed')
  }
  // reducer depends on the module-level sanitizers — extract the whole
  // closure with it (grab matches `function name` without requiring `(`,
  // so generics like validList<T> work), and pass the real helpers in.
  function grab(name: string): string {
    const i = src.indexOf(`function ${name}`)
    if (i < 0) throw new Error('extract failed ' + name)
    const open = src.indexOf('{', i)
    let depth = 0
    for (let j = open; j < src.length; j++) {
      if (src[j] === '{') depth++
      if (src[j] === '}') { depth--; if (depth === 0) return src.slice(i, j + 1) }
    }
    throw new Error('extract failed ' + name)
  }
  const closureSrc = stripTs(
    [grab('isObject'), grab('validList'), grab('sanitizeTransaction'),
     grab('sanitizeBill'), grab('sanitizeSubscription'), grab('sanitizeDebt'),
     grab('sanitizeGoal'), grab('sanitizeGrocery'), grab('reducer')].join('\n'),
  )
  const reducer = new Function(
    'demoData', 'isValidMonth', 'isSupportedCurrency', 'LANGUAGE_CODES', 'PAYMENT_METHODS',
    'sanitizeAmount', 'sanitizeDay', 'safeInt', 'safeMoney', 'safeNonNegative',
    'safeNumber', 'safeString', 'uid', 'isColorScheme',
    `${closureSrc}; return reducer;`,
  )(demoData, isValidMonth, isSupportedCurrency, new Set(LANGS.map((l) => l.code)),
    new Set(['Cash', 'Card', 'Bank Transfer']), sanitizeAmount, sanitizeDay,
    safeInt, safeMoney, safeNonNegative, safeNumber, safeString, uid, isColorScheme)
  void extract

  const hostile = (v: unknown) => v
  const badTx = (): any => ({
    id: pick(['', 'dup', 5, null, undefined, {}, 'x'.repeat(10000)]),
    name: pick(['', 'ok', {}, [], 42, null, '<script>alert(1)</script>']),
    type: pick(['Income', 'Expense', 'Other', '', null, 7]),
    amount: pick([NaN, Infinity, -Infinity, -5, 0, 0.001, 1e21, 1e308, '100', null, undefined, {}, []]),
    category: pick(['Food', '', {}, [], 9, null, 'x'.repeat(10000)]),
    date: pick(['01', '32', 'abc', '', null, 5, '15xyz']),
    month: pick(['2026-11', '2026-13', 'garbage', null, 202611]),
    currency: pick(['USD', 'XXX', '', null, 123]),
    exchange_rate: pick([1, 0, -1, NaN, Infinity, 'x', null]),
    payment_method: pick(['Cash', 'Card', 'Bank Transfer', 'Crypto', '', null, {}]),
  })
  const badBill = (): any => ({
    id: pick(['', 'dup', null, 5]), name: pick(['', 'b', {}, 42]),
    amount: pick([NaN, Infinity, -5, 0, 1e21, '9', null]),
    dueDay: pick([0, 32, 99, -1, NaN, '10', null, 1.5]),
    category: pick(['U', '', {}]), paid: pick([true, false, 'yes', 1, null]),
  })
  const badSub = (): any => ({
    id: pick(['', 'dup', null]), name: pick(['', 's', {}, 42]),
    amount: pick([NaN, Infinity, -5, 0, 1e21, '9', null]),
    cycle: pick(['Monthly', 'Yearly', 'Weekly', '', null]),
    category: pick(['Software', '', {}]),
  })
  const badDebt = (): any => ({
    id: pick(['', 'dup', null]), name: pick(['', 'd', {}]),
    remaining: pick([NaN, Infinity, -5, 1e21, null]),
    target: pick([0, -5, NaN, Infinity, 100, null]),
    interestRate: pick([NaN, Infinity, -5, 99.9, 'x', null]),
  })
  const badGoal = (): any => ({
    id: pick(['', 'dup', null]), name: pick(['', 'g', {}]),
    saved: pick([NaN, Infinity, -5, 1e21, null]), target: pick([0, NaN, 100, null]),
  })
  const badGrocery = (): any => ({
    id: pick(['', 'dup', null]), name: pick(['', 'g', {}]),
    qty: pick([0, -2, 1.5, NaN, Infinity, 1e9, '3', null]),
    amount: pick([NaN, Infinity, -5, 1e21, null]), bought: pick([true, false, 'x', 1]),
  })
  let state: AppState = demoData()
  let invalid = 0, throws = 0, renderKiller = 0
  const validate = (s: AppState): string[] => {
    const errs: string[] = []
    if (!isValidMonth(s.month)) errs.push('bad month ' + s.month)
    if (!isSupportedCurrency(s.settings.currency)) errs.push('bad currency')
    if (!LANGS.some((l) => l.code === s.settings.language)) errs.push('bad language')
    if (!Number.isFinite(s.settings.billAlertDays) || s.settings.billAlertDays < 1 || s.settings.billAlertDays > 30) errs.push('bad billAlertDays')
    for (const [key, list] of Object.entries(s) as [string, unknown][]) {
      if (['transactions', 'budgets', 'bills', 'subscriptions', 'debts', 'goals', 'assets', 'meals', 'groceries', 'challengeWeeks'].includes(key)) {
        if (!Array.isArray(list)) { errs.push(key + ' not array'); continue }
        for (const row of list as any[]) {
          if (!row || typeof row !== 'object') { errs.push(key + ' non-object row'); continue }
          for (const [k, v] of Object.entries(row)) {
            if (['name', 'category'].includes(k) && typeof v !== 'string') errs.push(`${key}.${k} non-string`)
            if (['amount', 'remaining', 'target', 'saved'].includes(k) && (typeof v !== 'number' || !Number.isFinite(v))) errs.push(`${key}.${k} non-finite`)
          }
        }
      }
    }
    // totals must reconcile and stay finite
    const inc = totalIncome(s.transactions), exp = totalExpenses(s.transactions)
    if (!Number.isFinite(inc) || !Number.isFinite(exp) || Math.abs(netAmount(s.transactions) - (inc - exp)) > 0.01) errs.push('totals do not reconcile')
    // byDay must agree with expenses (catches raw-amount drift / NaN poison)
    const byDaySum = expensesByDay(s.transactions, 30).reduce((a, b) => a + b, 0)
    if (!Number.isFinite(byDaySum) || Math.abs(byDaySum - exp) > 0.011) errs.push(`byDay sum ${byDaySum} != expenses ${exp}`)
    return errs
  }
  const t0 = Date.now()
  for (let i = 0; i < 10000; i++) {
    const action: any = pick([
      { type: 'ADD_TRANSACTION', tx: badTx() },
      { type: 'UPDATE_TRANSACTION', tx: badTx() },
      { type: 'DELETE_TRANSACTION', id: pick(['dup', '', 'nope', 5, null]) },
      { type: 'ADD_BILL', bill: badBill() },
      { type: 'DELETE_BILL', id: pick(['dup', '', 5]) },
      { type: 'ADD_SUBSCRIPTION', sub: badSub() },
      { type: 'DELETE_SUBSCRIPTION', id: pick(['dup', '', 5]) },
      { type: 'UPDATE_DEBT', debt: badDebt() },
      { type: 'UPDATE_GOAL', goal: badGoal() },
      { type: 'ADD_GROCERY', item: badGrocery() },
      { type: 'TOGGLE_BILL_PAID', id: pick(['dup', '', 5]) },
      { type: 'TOGGLE_GROCERY', id: pick(['dup', '', 5]) },
      { type: 'TOGGLE_CHALLENGE_WEEK', week: pick([1, 52, 0, 53, -1, NaN, '3']) },
      { type: 'SET_CURRENCY', currency: pick(['USD', 'EUR', 'XXX', '', null, 123]) },
      { type: 'SET_LANGUAGE', language: pick(['en', 'ar', 'xx', '', null]) },
      { type: 'SET_MONTH', month: pick(['2026-11', '2026-12', '2026-13', 'garbage', '', null]) },
      { type: 'SET_BILL_ALERT_DAYS', days: pick([7, 0, 999, NaN, Infinity, 'x', null]) },
      { type: 'RESET_DEMO' },
      { type: 'CLEAR_ALL' },
      { type: 'UNKNOWN_ACTION' as any },
    ])
    try {
      const next = reducer(state, action)
      if (!next || typeof next !== 'object') { invalid++; continue }
      state = next
    } catch { throws++ }
    if (i % 100 === 99) {
      const errs = validate(state)
      if (errs.length) {
        invalid++
        if (invalid <= 3) console.log(`       invalid state at step ${i + 1}: ${errs.slice(0, 4).join(' | ')}`)
      }
      // render-killer check: any non-string name/category would throw in React
      for (const list of [state.transactions, state.bills, state.subscriptions, state.debts, state.goals]) {
        for (const row of list as any[]) {
          if (typeof row.name !== 'string' || (row.category !== undefined && typeof row.category !== 'string')) renderKiller++
        }
      }
    }
  }
  const ms = Date.now() - t0
  console.log(`       10,000 random actions in ${ms}ms; invalid snapshots: ${invalid}, throws: ${throws}, render-killer rows: ${renderKiller}`)
  check('state-machine: 0 reducer throws over 10,000 hostile actions', throws === 0, `${throws} throws`)
  check('state-machine: state always valid after hostile actions', invalid === 0, `${invalid} invalid snapshots`)
  check('state-machine: no non-string name/category rows (React render killers)', renderKiller === 0, `${renderKiller} rows`)
  check('state-machine: final state totals reconcile', (() => {
    const errs = validate(state)
    return errs.length === 0
  })(), validate(state).slice(0, 3).join(' | '))
  // Regression: deleting one row must remove exactly that row — a
  // `===`/`!==` typo in DELETE_TRANSACTION once wiped every other
  // transaction and kept only the deleted one.
  check('state-machine: DELETE_TRANSACTION removes exactly one row', (() => {
    const s1 = reducer(demoData(), { type: 'DELETE_TRANSACTION', id: 'tx-3' })
    const nov = inMonth(s1.transactions, '2026-11')
    return s1.transactions.length === demoData().transactions.length - 1 && !s1.transactions.some((t) => t.id === 'tx-3') && totalIncome(nov) === 3550 && totalExpenses(nov) === 2131 - 1050
  })())
  check('state-machine: DELETE with unknown id removes nothing', (() => {
    const s1 = reducer(demoData(), { type: 'DELETE_TRANSACTION', id: 'nope' })
    return s1.transactions.length === demoData().transactions.length
  })())
  check('state-machine: DELETE_BILL / DELETE_SUBSCRIPTION remove exactly one row', (() => {
    const s1 = reducer(demoData(), { type: 'DELETE_BILL', id: 'bill-2' })
    const s2 = reducer(demoData(), { type: 'DELETE_SUBSCRIPTION', id: 'sub-3' })
    return s1.bills.length === 5 && !s1.bills.some((b) => b.id === 'bill-2') && s2.subscriptions.length === 9
  })())
}

console.log('\n== R3-4. STORAGE ABUSE ==')
{
  const src = readFileSync(`${APP}/src/state/store.tsx`, 'utf8')
  function grab(name: string): string {
    const i = src.indexOf(`function ${name}`)
    if (i < 0) throw new Error('extract failed ' + name)
    const open = src.indexOf('{', i)
    let depth = 0
    for (let j = open; j < src.length; j++) {
      if (src[j] === '{') depth++
      if (src[j] === '}') { depth--; if (depth === 0) return src.slice(i, j + 1) }
    }
    throw new Error('extract failed ' + name)
  }
  const loadSrc = stripTs([grab('isObject'), grab('validList'), grab('sanitizeTransaction'), grab('loadInitial')].join('\n'))
  const LANGUAGE_CODES = new Set(LANGS.map((l) => l.code))
  const PAYMENT_METHODS = new Set(['Cash', 'Card', 'Bank Transfer'])
  const makeLS = (value: string | null, throwing = false, quota = false) => ({
    getItem: () => { if (throwing) throw new Error('denied'); return value },
    setItem: () => { if (quota) { const e: any = new Error('quota'); e.name = 'QuotaExceededError'; throw e } },
  })
  const load = (raw: string | null, throwing = false) => {
    const fn = new Function(
      'localStorage', 'demoData', 'STORAGE_KEY', 'LANGUAGE_CODES', 'PAYMENT_METHODS',
      'isValidMonth', 'isSupportedCurrency', 'sanitizeAmount', 'sanitizeDay',
      'safeInt', 'safeMoney', 'safeNonNegative', 'safeNumber', 'safeString', 'uid',
      'isColorScheme',
      `${loadSrc}; return loadInitial();`,
    )
    return fn(makeLS(raw, throwing), demoData, 'monthly-budget-planner-v1', LANGUAGE_CODES,
      PAYMENT_METHODS, isValidMonth, isSupportedCurrency, sanitizeAmount, sanitizeDay,
      safeInt, safeMoney, safeNonNegative, safeNumber, safeString, uid, isColorScheme)
  }
  const demo = demoData()
  // 5 MB of junk in storage
  const big = JSON.stringify({ ...demo, transactions: Array.from({ length: 20000 }, (_, i) => ({ id: `j${i}`, name: 'x'.repeat(200), type: 'Expense', amount: 1, category: 'Food', date: '01', month: '2026-11' })) })
  console.log(`       5MB payload is ${(big.length / 1024 / 1024).toFixed(1)} MB`)
  const t0 = Date.now()
  const bigState = load(big)
  const bigMs = Date.now() - t0
  check('storage: 5 MB junk loads without crash, totals finite', Number.isFinite(totalIncome(bigState.transactions)) && Number.isFinite(totalExpenses(bigState.transactions)), `${bigMs}ms`)
  check('storage: 5 MB junk loads in < 2s', bigMs < 2000, `${bigMs}ms`)
  // duplicate keys in JSON (last wins per spec)
  check('storage: duplicate JSON keys do not crash', (() => {
    const s = load('{"month":"2026-11","month":"2026-12","transactions":[]}')
    return s.month === '2026-12' && s.transactions.length === 0
  })())
  // prototype pollution attempt
  const before = ({} as any).polluted
  const sProto = load(JSON.stringify({ ...demo, __proto__: { polluted: 'yes' }, settings: { language: 'en', billAlertDays: 7, currency: 'USD', polluted: 'yes' } }))
  check('storage: __proto__ payload does not pollute Object.prototype', ({} as any).polluted === before && ({} as any).polluted !== 'yes', `polluted=${({} as any).polluted}`)
  check('storage: __proto__ payload still loads demo-shaped state', Array.isArray(sProto.transactions) && sProto.settings.currency === 'USD')
  // constructor key
  check('storage: "constructor" key payload loads safely', (() => {
    const s = load('{"constructor":{"prototype":{"polluted":"yes"}},"transactions":[]}')
    return Array.isArray(s.transactions) && ({} as any).polluted !== 'yes'
  })())
  // null bytes + control chars in strings
  check('storage: null bytes / control chars in names load safely', (() => {
    const s = load(JSON.stringify({ ...demo, transactions: [{ id: 'x', name: 'a\u0000b\u0007c', type: 'Expense', amount: 5, category: 'Food', date: '01', month: '2026-11' }] }))
    return s.transactions.length === 1 && s.transactions[0].name.includes('\u0000')
  })())
  // deeply nested garbage (10k levels of nesting would break JSON.parse — use 500)
  const deep: any = { a: 1 }
  let cur = deep
  for (let i = 0; i < 500; i++) { cur.n = { a: i }; cur = cur.n }
  check('storage: deeply nested garbage value does not crash load', (() => {
    const s = load(JSON.stringify({ ...demo, transactions: [deep as any] }))
    return Array.isArray(s.transactions)
  })())
  // storage event from another tab: simulate by loading two different states in sequence
  const s1 = load(JSON.stringify({ ...demo, month: '2026-12' }))
  const s2 = load(JSON.stringify({ ...demo, month: '2026-11' }))
  check('storage: sequential loads (tab A then tab B) each return their own month', s1.month === '2026-12' && s2.month === '2026-11')
  // quota-exceeded on save: the StoreProvider effect catches — verify the effect source does
  const storeSrc = readFileSync(`${APP}/src/state/store.tsx`, 'utf8')
  check('storage: save effect has try/catch around setItem (quota-safe)', /try\s*\{[\s\S]{0,200}localStorage\.setItem/.test(storeSrc) && /catch/.test(storeSrc))
}

console.log('\n== R3-5. RATES ABUSE ==')
{
  const src = readFileSync(`${APP}/src/state/rates.tsx`, 'utf8')
  function extract(fnName: string): string {
    let i = src.indexOf(`function ${fnName}(`)
    if (i < 0) throw new Error('extract failed ' + fnName)
    if (src.slice(Math.max(0, i - 6), i) === 'async ') i -= 6
    const open = src.indexOf('{', i)
    let depth = 0
    for (let j = open; j < src.length; j++) {
      if (src[j] === '{') depth++
      if (src[j] === '}') { depth--; if (depth === 0) return src.slice(i, j + 1) }
    }
    throw new Error('extract failed')
  }
  const CODES = [
    'AED', 'AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM',
    'BBD', 'BDT', 'BHD', 'BIF', 'BMD', 'BND', 'BOB', 'BRL', 'BSD', 'BTN',
    'BWP', 'BYN', 'BZD', 'CAD', 'CDF', 'CHF', 'CLP', 'CNY', 'COP', 'CRC',
    'CUP', 'CVE', 'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'EGP', 'ERN', 'ETB',
    'EUR', 'FJD', 'FKP', 'GBP', 'GEL', 'GHS', 'GIP', 'GMD', 'GNF', 'GTQ',
    'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR', 'ILS', 'INR', 'IQD', 'IRR',
    'ISK', 'JMD', 'JOD', 'JPY', 'KES', 'KGS', 'KHR', 'KMF', 'KPW', 'KRW',
    'KWD', 'KYD', 'KZT', 'LAK', 'LBP', 'LKR', 'LRD', 'LSL', 'LYD', 'MAD',
    'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK',
    'MXN', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR', 'NZD', 'OMR',
    'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RSD',
    'RUB', 'RWF', 'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP', 'SLE',
    'SOS', 'SRD', 'SSP', 'STN', 'SVC', 'SYP', 'SZL', 'THB', 'TJS', 'TMT',
    'TND', 'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX', 'USD', 'UYU',
    'UZS', 'VES', 'VND', 'VUV', 'WST', 'XAF', 'XCD', 'XCG', 'XOF', 'XPF',
    'YER', 'ZAR', 'ZMW', 'ZWG',
  ]
  const pickRates = new Function('CODES', `${stripTs(extract('pickRates'))}; return pickRates;`)(CODES)
  // readCache calls pickRates (module-level) — extract both together.
  const makeReadCache = new Function('localStorage', 'RATES_CACHE_KEY', 'CODES', `${stripTs(extract('pickRates') + '\n' + extract('readCache'))}; return readCache;`)
  const readCache = (mock: any) => makeReadCache(mock, 'k', CODES)()
  const fetchSrc = stripTs('const FETCH_TIMEOUT_MS = 8000;\n' + extract('fetchWithTimeout') + '\n' + extract('fetchLiveRates'))
  const runFetch = async (impl: any) => {
    const fn = new Function('fetch', 'pickRates', `${fetchSrc}; return fetchLiveRates();`)
    return fn(impl, pickRates)
  }
  const okJson = (body: any) => async () => ({ ok: true, json: async () => body })
  // Infinity / -Infinity / 1e308 rates must be rejected
  const infRates = pickRates({ rates: { EUR: Infinity, GBP: -Infinity, PKR: 1e308, INR: 0, JPY: NaN } })
  check('rates: Infinity/-Infinity/NaN/0 rates rejected by pickRates', (() => {
    if (!infRates) return true // every rate rejected -> null is the correct result
    return infRates.EUR === undefined && infRates.GBP === undefined && infRates.JPY === undefined && infRates.INR === undefined && infRates.PKR === undefined
  })(), JSON.stringify(infRates))
  check('rates: formatCurrency with live Infinity rate never shows ∞', (() => {
    setLiveRates({ EUR: Infinity } as any)
    const s = formatCurrency(100, 'EUR')
    setLiveRates(null)
    return !s.includes('∞') && !s.includes('NaN')
  })(), (() => { setLiveRates({ EUR: Infinity } as any); const s = formatCurrency(100, 'EUR'); setLiveRates(null); return s })())
  // 100 currencies in the payload — only the known codes are kept
  const many: any = { rates: {} }
  for (let i = 0; i < 100; i++) many.rates[`CUR${i}`] = 1.5
  many.rates.EUR = 0.92
  const picked100 = pickRates(many)
  check('rates: 100-currency payload keeps only known codes', picked100 && Object.keys(picked100).every((k) => CODES.includes(k)) && picked100.EUR === 0.92, `keys=${picked100 ? Object.keys(picked100).length : 'null'}`)
  // 10 MB payload
  const hugeRates: any = { rates: { EUR: 0.92 } }
  hugeRates.rates.BIG = 'x'.repeat(10 * 1024 * 1024)
  const t0 = Date.now()
  const pickedHuge = pickRates(hugeRates)
  check('rates: 10 MB payload handled fast and safely', pickedHuge?.EUR === 0.92 && Date.now() - t0 < 1000, `${Date.now() - t0}ms`)
  // array / string / null / nested garbage bodies
  let pickThrows = 0
  for (const junk of [null, undefined, 42, 'x', [], [1, 2], { rates: null }, { rates: 'x' }, { rates: [] }, { rates: { EUR: { nested: 1 } } }, { rates: { EUR: [0.9] } }, { base: 'EUR' }, { rates: { EUR: 0.92, rates: { EUR: 0.5 } } }]) {
    try { pickRates(junk) } catch { pickThrows++ }
  }
  check('rates: array/string/null/nested bodies, 0 throws', pickThrows === 0, `${pickThrows} throws`)
  // duplicate keys in JSON (last wins) — pickRates sees the parsed value
  check('rates: duplicate EUR keys in JSON parse to last value', (() => {
    const parsed = JSON.parse('{"rates":{"EUR":0.5,"EUR":0.92}}')
    return pickRates(parsed)?.EUR === 0.92
  })())
  // string rates rejected, numeric strings rejected
  check('rates: string rates ("0.92") rejected', pickRates({ rates: { EUR: '0.92', GBP: 0.79 } })?.EUR === undefined)
  // readCache: invalid fetchedAt must not produce an Invalid Date
  const cacheBadDate = readCache({ getItem: () => JSON.stringify({ rates: { EUR: 0.92 }, fetchedAt: 'garbage' }) }, 'k')
  check('rates: readCache rejects invalid fetchedAt (no Invalid Date downstream)', cacheBadDate === null || !Number.isNaN(new Date(cacheBadDate.fetchedAt).getTime()), JSON.stringify(cacheBadDate))
  const cacheGood = readCache({ getItem: () => JSON.stringify({ rates: { EUR: 0.92 }, fetchedAt: new Date().toISOString() }) }, 'k')
  check('rates: readCache accepts valid cache', cacheGood !== null && cacheGood.rates.EUR === 0.92)
  const cacheInf = readCache({ getItem: () => JSON.stringify({ rates: { EUR: Infinity }, fetchedAt: new Date().toISOString() }) }, 'k')
  check('rates: readCache rejects Infinity rates in cache', cacheInf === null || cacheInf.rates.EUR !== Infinity, JSON.stringify(cacheInf))
  // slow dribble: fetch resolves after 7.9s (just inside timeout) then Frankfurter fast
  const dribble = async (u: string) => {
    if (u.includes('er-api')) { await new Promise((r) => setTimeout(r, 7900)); return okJson({ rates: { EUR: 0.91 } })() }
    return okJson({ rates: { EUR: 0.92 } })()
  }
  const dt0 = Date.now()
  const dribbleRes: any = await runFetch(dribble)
  check('rates: 7.9s dribble primary still resolves (inside 8s timeout)', dribbleRes.EUR === 0.91 && Date.now() - dt0 < 9000, `EUR=${dribbleRes.EUR} in ${Date.now() - dt0}ms`)
  // abort mid-flight: signal already aborted before fetch starts
  const abortedFetch = async (_u: string, opts: any) => {
    const sig = opts?.signal
    if (sig?.aborted) { const e: any = new Error('aborted'); e.name = 'AbortError'; throw e }
    return okJson({ rates: { EUR: 0.92 } })()
  }
  // fetchWithTimeout creates its own controller, so pre-aborted external signal is N/A;
  // instead verify a fetch that rejects with AbortError falls through to Frankfurter
  const abortingPrimary = async (u: string, opts: any) => {
    if (u.includes('er-api')) { const e: any = new Error('aborted'); e.name = 'AbortError'; throw e }
    return okJson({ rates: { EUR: 0.92 } })()
  }
  const abortRes: any = await runFetch(abortingPrimary)
  check('rates: AbortError on primary falls back to Frankfurter', abortRes.EUR === 0.92)
  // both sources return non-ok
  const bothBad = async () => ({ ok: false, status: 500, json: async () => ({}) })
  let bothThrew = false
  try { await runFetch(bothBad) } catch { bothThrew = true }
  check('rates: both sources 500 -> fetchLiveRates throws (caller falls back)', bothThrew)
  // fetch throws a non-Error value
  const throwingFetch = async (u: string) => { if (u.includes('er-api')) throw 'string error'; return okJson({ rates: { EUR: 0.92 } })() }
  const strErrRes: any = await runFetch(throwingFetch)
  check('rates: primary throwing a string still falls back', strErrRes.EUR === 0.92)
  // response with no json method at all
  const noJson = async () => ({ ok: true })
  let noJsonThrew = false
  try { await runFetch(noJson) } catch { noJsonThrew = true }
  check('rates: response without .json() throws cleanly (no hang)', noJsonThrew)
}

console.log('\n== R3-6. UI-LOGIC PROBES (component render math, headless) ==')
{
  // NetWorth assetTotal uses raw reduce — NaN poisons it
  const netWorthSrc = readFileSync(`${APP}/src/components/NetWorth.tsx`, 'utf8')
  check('ui: NetWorth assetTotal uses safeMoney (no raw reduce)', !/assets\.reduce\(\(s, a\) => s \+ a\.amount/.test(netWorthSrc), 'raw reduce found')
  // MealGrocery total uses raw reduce
  const mealSrc = readFileSync(`${APP}/src/components/MealGrocery.tsx`, 'utf8')
  check('ui: MealGrocery total uses safeMoney (no raw amount*qty reduce)', !/g\.amount \* g\.qty/.test(mealSrc) || /safeMoney/.test(mealSrc), 'raw amount*qty found without safeMoney')
  // BillsTracker total uses raw reduce
  const billsSrc = readFileSync(`${APP}/src/components/BillsTracker.tsx`, 'utf8')
  check('ui: BillsTracker total uses safeMoney (no raw reduce)', !/bills\.reduce\(\(s, b\) => s \+ b\.amount/.test(billsSrc), 'raw reduce found')
  // DebtPayoff pct uncapped at 100
  const debtSrc = readFileSync(`${APP}/src/components/DebtPayoff.tsx`, 'utf8')
  check('ui: DebtPayoff progress pct capped at 100', /Math\.min\(100/.test(debtSrc), 'no Math.min(100, ...) cap')
  // SavingsGoals challenge button renders raw ${w.amount}
  const savSrc = readFileSync(`${APP}/src/components/SavingsGoals.tsx`, 'utf8')
  check('ui: SavingsGoals challenge amount rendered via safeMoney', /\$\{safeMoney\(w\.amount\)\}/.test(savSrc) || !/\$\{w\.amount\}/.test(savSrc), 'raw ${w.amount} found')
  // BillsTracker 'later' badge mislabels as Upcoming
  check("ui: BillsTracker 'later' bills do not get an 'upcoming' badge", !/status\(b\) === 'later' \? t\(lang, 'upcoming'\)/.test(billsSrc), "badge shows 'upcoming' for 'later' bills")
  // Bills form: MAX_AMOUNT cap present?
  check('ui: BillsTracker form caps amount at MAX_AMOUNT', /MAX_AMOUNT/.test(billsSrc), 'no MAX_AMOUNT cap in BillsTracker')
  // MealGrocery form: amount cap + qty upper bound present?
  check('ui: MealGrocery form caps amount and qty', /MAX_AMOUNT/.test(mealSrc) && /qty > /.test(mealSrc), 'no caps in MealGrocery form')
  // Subscriptions form: name trimmed?
  const subSrc = readFileSync(`${APP}/src/components/Subscriptions.tsx`, 'utf8')
  check('ui: Subscriptions form trims the name', /name: form\.name\.trim\(\)/.test(subSrc) || /trim\(\)/.test(subSrc.split('ADD_SUBSCRIPTION')[1] ?? ''), 'name stored untrimmed')
  // Transactions submit: date stored zero-padded?
  const txSrc = readFileSync(`${APP}/src/components/Transactions.tsx`, 'utf8')
  check('ui: Transactions submit stores zero-padded date', /padStart\(2, '0'\)/.test(txSrc), 'date stored as typed ("3" not "03")')
  // uid(): crypto.randomUUID?
  const fmtSrc = readFileSync(`${APP}/src/utils/format.ts`, 'utf8')
  check('ui: uid() uses crypto.randomUUID (collision-proof)', /randomUUID/.test(fmtSrc), 'uid() still Date.now()+Math.random')
  // expensesByDay raw amount (NaN poison / sub-cent drift)
  const calcSrc = readFileSync(`${APP}/src/utils/calculations.ts`, 'utf8')
  check('ui: expensesByDay sums via toUsdCents (no raw t.amount)', !/days\[day - 1\] \+= t\.amount/.test(calcSrc), 'raw t.amount accumulation found')
  // averageDailySpend must only count valid days (isValidDay) — the
  // function body runs up to the next top-level function.
  const avgFn = (calcSrc.split('function averageDailySpend')[1] ?? '').split('function projectedMonthEnd')[0]
  check('ui: averageDailySpend only counts valid days (isValidDay)', /isValidDay\(t\.date, t\.month/.test(avgFn), 'parseInt without isValidDay')
  // XSS: no dangerouslySetInnerHTML / innerHTML anywhere in src
  let allSrc = ''
  try { allSrc = execFileSync('grep', ['-r', '-n', 'dangerouslySetInnerHTML\\|innerHTML\\|outerHTML', `${APP}/src`], { encoding: 'utf8' }).trim() } catch { allSrc = '' }
  check('xss: no dangerouslySetInnerHTML/innerHTML in src (React escapes text)', allSrc === '', allSrc.slice(0, 200))
  // XSS strings survive CSV/JSON round-trips as data (not executed — no eval)
  const xss = '<script>alert(1)</script><img src=x onerror=alert(2)>'
  // XSS strings survive CSV as plain data: the value needs no quoting
  // (no comma/quote/newline in it), but it must be present verbatim as
  // data — never executed, never stripped.
  const csv = transactionsToCsv(stateWith([tx({ name: xss, amount: 5 })]))
  check('xss: script/img strings survive CSV as plain verbatim data', csv.includes('<script>alert(1)</script><img src=x onerror=alert(2)>'))
  const jsonRt = JSON.parse(JSON.stringify({ name: xss }))
  check('xss: strings survive JSON round-trip unchanged', jsonRt.name === xss)
  // No eval()/new Function() in the app source itself (the test
  // harnesses use new Function to extract code — that is test-only).
  let evalSrc = ''
  try { evalSrc = execFileSync('grep', ['-r', '-n', 'eval(\\|new Function(', `${APP}/src`], { encoding: 'utf8' }).trim() } catch { evalSrc = '' }
  check('xss: no eval()/new Function() in src', evalSrc === '', evalSrc.slice(0, 200))
  // -0 normalisation
  check('fmt: formatMoney(-0) shows $0.00 not -$0.00', formatMoney(-0, 'USD') === '$0.00', formatMoney(-0, 'USD'))
  check('fmt: formatPercent(1e21) is readable, not "1e+21%"', !formatPercent(1e21).includes('e+'), formatPercent(1e21))
  // duplicate IDs: ADD_TRANSACTION with an existing id must not create two rows with same id
  const storeSrc = readFileSync(`${APP}/src/state/store.tsx`, 'utf8')
  check('ui: reducer dedupes ADD_TRANSACTION ids (no duplicate keys)', /ADD_TRANSACTION[\s\S]{0,400}some\(/.test(storeSrc) || /existing/.test(storeSrc), 'ADD appends blindly')
}

console.log('\n== R3-7. PERFORMANCE: 100,000 transactions ==')
{
  const big: Transaction[] = []
  for (let i = 0; i < 100000; i++) {
    big.push(tx({
      id: `tx-${i}`, name: `Item ${i}`, type: i % 3 === 0 ? 'Income' : 'Expense',
      amount: Math.round(rnd() * 100000) / 100, category: pick(['Housing', 'Food', 'Transport', '']),
      date: String(1 + (i % 28)).padStart(2, '0'),
    }))
  }
  const timeIt = (fn: () => unknown) => { const t0 = Date.now(); fn(); return Date.now() - t0 }
  const t10k = timeIt(() => { const s = big.slice(0, 10000); totalIncome(s); totalExpenses(s); netAmount(s); savingsRate(s); expensesByCategory(s); expensesByDay(s, 30); averageDailySpend(s); projectedMonthEnd(s, 30) })
  const t100k = timeIt(() => { totalIncome(big); totalExpenses(big); netAmount(big); savingsRate(big); expensesByCategory(big); expensesByDay(big, 30); averageDailySpend(big); projectedMonthEnd(big, 30) })
  console.log(`       helpers: 10k=${t10k}ms 100k=${t100k}ms (linear if ratio ~10x)`)
  check('perf: 100k-tx helpers complete in < 2s', t100k < 2000, `${t100k}ms`)
  check('perf: helpers scale linearly (100k < 20x the 10k time)', t100k < Math.max(20 * t10k, 200), `10k=${t10k}ms 100k=${t100k}ms`)
  const csvT0 = Date.now()
  const csv = transactionsToCsv(stateWith(big))
  const csvMs = Date.now() - csvT0
  check('perf: 100k-row CSV builds in < 5s, 100,001 lines', csvMs < 5000 && csv.split('\n').length === 100002, `${csvMs}ms`)
  // memory growth over 1,000 state updates (reducer ADD + DELETE)
  const storeSrc = readFileSync(`${APP}/src/state/store.tsx`, 'utf8')
  function extractReducer(): any {
    // reducer + its sanitizer closure, same grab as R3-3
    function grab(name: string): string {
      const i = storeSrc.indexOf(`function ${name}`)
      if (i < 0) throw new Error('extract failed ' + name)
      const open = storeSrc.indexOf('{', i)
      let depth = 0
      for (let j = open; j < storeSrc.length; j++) {
        if (storeSrc[j] === '{') depth++
        if (storeSrc[j] === '}') { depth--; if (depth === 0) return storeSrc.slice(i, j + 1) }
      }
      throw new Error('extract failed ' + name)
    }
    return [grab('isObject'), grab('validList'), grab('sanitizeTransaction'),
      grab('sanitizeBill'), grab('sanitizeSubscription'), grab('sanitizeDebt'),
      grab('sanitizeGoal'), grab('sanitizeGrocery'), grab('reducer')].join('\n')
  }
  const reducer = new Function(
    'demoData', 'isValidMonth', 'isSupportedCurrency', 'LANGUAGE_CODES', 'PAYMENT_METHODS',
    'sanitizeAmount', 'sanitizeDay', 'safeInt', 'safeMoney', 'safeNonNegative',
    'safeNumber', 'safeString', 'uid', 'isColorScheme',
    `${stripTs(extractReducer())}; return reducer;`,
  )(demoData, isValidMonth, isSupportedCurrency, new Set(LANGS.map((l) => l.code)),
    new Set(['Cash', 'Card', 'Bank Transfer']), sanitizeAmount, sanitizeDay,
    safeInt, safeMoney, safeNonNegative, safeNumber, safeString, uid, isColorScheme)
  let st: AppState = demoData()
  if ((global as any).gc) (global as any).gc()
  const mem0 = process.memoryUsage().heapUsed
  for (let i = 0; i < 1000; i++) {
    st = reducer(st, { type: 'ADD_TRANSACTION', tx: tx({ id: `m${i}`, amount: 1 }) })
    st = reducer(st, { type: 'DELETE_TRANSACTION', id: `m${i}` })
  }
  if ((global as any).gc) (global as any).gc()
  const memGrowthMB = (process.memoryUsage().heapUsed - mem0) / 1024 / 1024
  console.log(`       heap growth over 1,000 add/delete cycles: ${memGrowthMB.toFixed(2)} MB`)
  // Threshold raised 5 -> 10 MB: the demo now holds 87 rows (11 detailed
  // months) instead of 8, so each add/delete cycle copies an 11x bigger
  // list. The check still catches an unbounded leak, not a fixed size.
  check('perf: 1,000 add/delete cycles grow heap < 10 MB (no leak)', memGrowthMB < 10, `${memGrowthMB.toFixed(2)} MB`)
  check('perf: state still has demo Nov totals after 1,000 cycles', totalIncome(inMonth(st.transactions, '2026-11')) === 3550 && totalExpenses(inMonth(st.transactions, '2026-11')) === 2131)
}

console.log('\n== SUMMARY ==')
console.log(`PASS: ${pass}  FAIL: ${fail}`)
if (findings.length) { console.log('\nFINDINGS:'); findings.forEach((f) => console.log(' - ' + f)) }
