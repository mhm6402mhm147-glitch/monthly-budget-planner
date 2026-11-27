// Failure-point test harness for the TypeScript/React Monthly Budget Planner.
// Imports the REAL source modules (calculations, exportCsv, currencies,
// demoData, translations) and exercises them with hostile inputs.
// The rates.tsx pickRates/fetchLiveRates and store.tsx loadInitial functions
// are not exported, so they are extracted VERBATIM from source (with their
// dependency closures) and evaluated with mocked globals — the extracted
// text is the code under test.
// ROUND 2 (2026-11-27): all round-1 crash scenarios now assert FIXED
// behaviour — sanitised values / safe fallbacks instead of crashes.
// Run: esbuild tests/failure-tests.ts --bundle --format=esm --platform=node
//        --outfile=/tmp/failure-tests.mjs && node /tmp/failure-tests.mjs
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
import { formatCurrency, convertFromUsd, rateFor, CURRENCIES } from '../src/data/currencies'
import { t, translations, LANGS } from '../src/i18n/translations'
import type { AppState, Transaction } from '../src/types'

const ESBUILD = '/home/hatch/workspace/monthly-budget-planner/app/node_modules/.bin/esbuild'
function stripTs(tsCode: string): string {
  const tmp = '/tmp/strip-ts-input.ts'
  writeFileSync(tmp, tsCode)
  return execFileSync(ESBUILD, [tmp], { encoding: 'utf8' })
}

let pass = 0, fail = 0, crash = 0
const findings: string[] = []
function check(name: string, cond: boolean, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${name}`) }
  else { fail++; findings.push(`${name} ${detail}`); console.log(`  FAIL  ${name} ${detail}`) }
}
function expectCrash(name: string, fn: () => unknown) {
  try { const v = fn(); fail++; findings.push(`${name} — expected crash, got: ${JSON.stringify(v)?.slice(0, 120)}`); console.log(`  FAIL  ${name} (no crash, returned ${JSON.stringify(v)?.slice(0, 80)})`) }
  catch (e: any) { crash++; console.log(`  CRASH (as expected)  ${name} -> ${e.constructor.name}: ${e.message}`) }
}
function expectNoCrash(name: string, fn: () => unknown) {
  try { const v = fn(); pass++; console.log(`  PASS  ${name} -> ${JSON.stringify(v)?.slice(0, 120)}`) }
  catch (e: any) { fail++; findings.push(`${name} — unexpected crash: ${e.message}`); console.log(`  FAIL  ${name} CRASHED: ${e.constructor.name}: ${e.message}`) }
}
const tx = (o: Partial<Transaction>): Transaction => ({
  id: 't', name: 'X', type: 'Expense', amount: 0, category: 'Food',
  date: '01', month: '2026-11', currency: 'USD', exchange_rate: 1,
  payment_method: 'Cash', ...o,
} as Transaction)
const stateWith = (txs: Transaction[]): AppState => ({ ...demoData(), transactions: txs })

console.log('\n== 1. DEMO TOTALS (recomputed from demoData) ==')
{
  const d = demoData()
  const monthTx = inMonth(d.transactions, '2026-11')
  const inc = totalIncome(monthTx), exp = totalExpenses(monthTx), net = netAmount(monthTx)
  const rate = savingsRate(monthTx)
  check('income = 3550', inc === 3550, `got ${inc}`)
  check('expenses = 2131', exp === 2131, `got ${exp}`)
  check('net = 1419', net === 1419, `got ${net}`)
  check('savings rate = 39.97%', Math.abs(rate - 39.9718) < 0.001, `got ${rate}`)
  check('subs monthly = 319.27', Math.abs(subscriptionsMonthlyTotal(d.subscriptions) - 319.27) < 0.001, `got ${subscriptionsMonthlyTotal(d.subscriptions)}`)
  check('debt remaining = 13500', debtRemainingTotal(d.debts) === 13500)
  const sv = savingsTotal(d.goals); check('savings 2770/9000', sv.saved === 2770 && sv.target === 9000, `got ${sv.saved}/${sv.target}`)
  check('net worth = 58370', netWorthTotal(d.assets) - debtRemainingTotal(d.debts) === 58370)
  check('52-week target = 1378', challengeTarget(d.challengeWeeks) === 1378)
  check('52-week saved (20 wks) = 210', challengeSaved(d.challengeWeeks) === 210, `got ${challengeSaved(d.challengeWeeks)}`)
  check('float trap 0.1+0.2: cents math exact', toUsdCents(0.1) + toUsdCents(0.2) === 30)
}

console.log('\n== 2. ANALYTICS EDGE CASES ==')
{
  check('empty month: income 0', totalIncome([]) === 0)
  check('empty month: expenses 0', totalExpenses([]) === 0)
  check('empty month: net 0', netAmount([]) === 0)
  check('empty month: savingsRate 0 (no div-by-zero)', savingsRate([]) === 0)
  check('zero income + expenses: savingsRate 0, net negative', savingsRate([tx({ amount: 100 })]) === 0 && netAmount([tx({ amount: 100 })]) === -100)
  check('only income: savingsRate 100', savingsRate([tx({ type: 'Income', amount: 500 })]) === 100)
  check('topCategory empty -> null', topCategory([]) === null)
  check('averageDailySpend empty -> 0/0', (() => { const r = averageDailySpend([]); return r.avg === 0 && r.elapsedDays === 0 })())
  check('projectedMonthEnd empty -> 0', projectedMonthEnd([]) === 0)
  check('expensesByDay empty -> 30 zeros', expensesByDay([], 30).every((v) => v === 0))
  // hostile dates
  const weird = [
    tx({ amount: 10, date: 'abc' }), tx({ amount: 20, date: '32' }),
    tx({ amount: 30, date: '00' }), tx({ amount: 40, date: '3' }),
    tx({ amount: 50, date: '03' }), tx({ amount: 60, date: '' }),
    tx({ amount: 70, date: '15xyz' }),
  ]
  const byDay = expensesByDay(weird, 30)
  check('expensesByDay: "3" and "03" both land on day 3', byDay[2] === 90, `day3=${byDay[2]}`)
  check('expensesByDay: "15xyz" now dropped (strict day validation)', byDay[14] === 0, `day15=${byDay[14]}`)
  check('expensesByDay: "abc"/"32"/"00"/""/"15xyz" dropped, only 3+03 count', byDay.reduce((s, v) => s + v, 0) === 90, `sum=${byDay.reduce((s, v) => s + v, 0)}`)
  const avg = averageDailySpend(weird)
  // Round 3: only the valid-day rows ('3' = 40, '03' = 50) count, so
  // elapsedDays is 3 and avg is 90/3 = 30 — consistent with
  // expensesByDay, whose sum is also 90. The old 280/15 expectation
  // divided the FULL total (including invalid-date rows) by a
  // parseInt day count, which overstated the daily burn.
  check('averageDailySpend: elapsedDays counts only valid days (3)', avg.elapsedDays === 3, `elapsedDays=${avg.elapsedDays}`)
  check('averageDailySpend: avg = 90/3 = $30 (agrees with expensesByDay)', Math.abs(avg.avg - 30) < 0.001, `avg=${avg.avg}`)
  // NaN / Infinity / huge amounts in state (corrupt storage) — now guarded to 0
  check('totalIncome with NaN amount = 0 (was $NaN)', totalIncome([tx({ type: 'Income', amount: NaN })]) === 0)
  check('totalExpenses with NaN amount = 0', totalExpenses([tx({ amount: NaN })]) === 0)
  check('totalExpenses with Infinity = 0 (was $∞)', totalExpenses([tx({ amount: Infinity })]) === 0)
  check('toUsdCents(1e21) = 0 (was unsafe integer)', toUsdCents(1e21) === 0)
  console.log(`       toUsdCents(0.001) = ${toUsdCents(0.001)} -> fromUsdCents = ${fromUsdCents(toUsdCents(0.001))} (sub-cent amount rounds to $0.00)`)
}

console.log('\n== 3. CSV EXPORT ==')
{
  const empty = transactionsToCsv(stateWith([]))
  check('CSV empty state = header only', empty === CSV_COLUMNS.join(',') + '\n', JSON.stringify(empty))
  const tricky = stateWith([
    tx({ name: 'Café, "quoted" ☕', amount: 12.34, date: '05', category: 'Food, Drink', description: undefined as any }),
    tx({ name: 'Line1\nLine2\rLine3', amount: 1.5, date: '06' }),
    tx({ name: 'Emoji 😀 and العربية نص', amount: 2, date: '07', currency: 'PKR' as any, exchange_rate: 276.27 }),
    tx({ name: 'trailing space ', amount: 0.1, date: '3' }),
  ])
  const csv = transactionsToCsv(tricky)
  console.log(csv)
  check('CSV: comma+quote escaped with ""', csv.includes('"Café, ""quoted"" ☕"'))
  check('CSV: newline inside quotes', csv.includes('"Line1\nLine2\rLine3"'))
  check('CSV: date "3" padded to 03', csv.includes('2026-11-03'))
  check('CSV: no BOM in transactionsToCsv itself (BOM added in downloadCsv)', !csv.startsWith('\uFEFF'))
  check('CSV: downloadCsv adds UTF-8 BOM', readFileSync('/home/hatch/workspace/monthly-budget-planner/app/src/utils/exportCsv.ts', 'utf8').includes("'\\uFEFF'"))
  check('CSV: tx with missing date sanitised to 01, no crash', transactionsToCsv(stateWith([tx({ date: undefined as any })])).includes('2026-11-01'))
  check('CSV: tx with string amount sanitised to 0.00, no crash', transactionsToCsv(stateWith([tx({ amount: '100' as any })])).includes(',0.00,'))
  check('CSV: tx with NaN amount -> 0.00', transactionsToCsv(stateWith([tx({ amount: NaN })])).includes(',0.00,'))
  check('CSV: tx with missing name -> empty, not "undefined"', !transactionsToCsv(stateWith([tx({ name: undefined as any })])).includes('undefined'))
  check('CSV: tx with null month+date -> state month + 01', transactionsToCsv(stateWith([{ ...tx({}), month: null as any, date: null as any }])).includes('2026-11-01'))
}

console.log('\n== 4. CURRENCY / Intl ==')
{
  check('154 currencies listed', CURRENCIES.length === 154, `got ${CURRENCIES.length}`)
  check('rateFor USD = 1', rateFor('USD') === 1)
  check('formatCurrency with undefined code falls back to USD $100.00', formatCurrency(100, undefined as any) === '$100.00')
  check('formatCurrency with 2-letter code "US" falls back to USD', formatCurrency(100, 'US' as any) === '$100.00')
  check('formatCurrency with empty code falls back to USD', formatCurrency(100, '' as any) === '$100.00')
  check('formatCurrency with bogus code "ABC" falls back to USD', formatCurrency(100, 'ABC' as any) === '$100.00')
  check('formatCurrency with "XXX" falls back to USD (no generic sign)', formatCurrency(100, 'XXX' as any) === '$100.00')
  check('formatCurrency(NaN) = $0.00', formatCurrency(NaN, 'USD') === '$0.00')
  check('formatCurrency(Infinity) = $0.00', formatCurrency(Infinity, 'USD') === '$0.00')
  check('JPY zero-decimal formatting', formatCurrency(100, 'JPY') === '¥14,900', formatCurrency(100, 'JPY'))
  check('convertFromUsd huge 1e15', Number.isFinite(convertFromUsd(1e15, 'PKR')))
  console.log(`       formatCurrency(1e21, USD) = ${formatCurrency(1e21, 'USD')}`)
  // Editor round-trip drift: openEdit shows amount*rate rounded to 2dp, save divides by rate
  let worst = 0, worstCase = ''
  for (const rate of [0.9121, 276.27, 149, 0.79, 83.5, 1.52]) {
    for (let cents = 1; cents <= 50000; cents += 7) {
      const usd = cents / 100
      const shown = Math.round(usd * rate * 100) / 100
      const back = Math.round((shown / rate) * 100) / 100
      const drift = Math.abs(back - usd)
      if (drift > worst) { worst = drift; worstCase = `usd=${usd} rate=${rate} shown=${shown} back=${back}` }
    }
  }
  console.log(`       worst editor round-trip drift: $${worst.toFixed(4)} (${worstCase})`)
  check('editor round-trip drift never exceeds $0.01', worst <= 0.011, `worst=${worst}`)
}

console.log('\n== 5. I18N ==')
{
  const keyCount = Object.keys(translations.en).length
  console.log(`       en keys: ${keyCount}`)
  for (const l of LANGS) {
    const n = Object.keys((translations as any)[l.code] ?? {}).length
    check(`i18n ${l.code} has all ${keyCount} keys`, n === keyCount, `got ${n}`)
    const missing = Object.keys(translations.en).filter((k) => !(translations as any)[l.code]?.[k])
    if (missing.length) console.log(`       ${l.code} missing: ${missing.join(',')}`)
  }
  check('t() unknown language falls back to English', t('xx' as any, 'dashboard') === 'Dashboard')
  check('t() unknown key returns key itself', t('en', 'noSuchKey' as any) === 'noSuchKey')
  check('t() ar dashboard is Arabic', t('ar', 'dashboard') === 'لوحة التحكم')
}

console.log('\n== 6. MONTH VALIDATION ==')
{
  const re = /^\d{4}-(0[1-9]|1[0-2])$/
  check('SET_MONTH regex accepts 2026-11', re.test('2026-11'))
  check('SET_MONTH regex REJECTS 2026-13 (fixed)', !re.test('2026-13'))
  check('SET_MONTH regex REJECTS 2026-00 (fixed)', !re.test('2026-00'))
  check('SET_MONTH regex rejects "garbage"', !re.test('garbage'))
  check('SET_MONTH regex rejects 2026-1', !re.test('2026-1'))
  const d = demoData()
  check('inMonth with month 2026-13 matches nothing', inMonth(d.transactions, '2026-13').length === 0)
  check('inMonth: tx without month defaults to 2026-11', inMonth([tx({ month: undefined as any })], '2026-11').length === 1)
}

console.log('\n== 7. RATES — pickRates / fetchLiveRates (verbatim extraction) ==')
{
  const src = readFileSync('/home/hatch/workspace/monthly-budget-planner/app/src/state/rates.tsx', 'utf8')
  // brace-matching extractor
  function extract(fnName: string): string {
    let i = src.indexOf(`function ${fnName}(`)
    if (i < 0) throw new Error('extract failed ' + fnName)
    if (src.slice(Math.max(0, i - 6), i) === 'async ') i -= 6 // keep `async` keyword
    const open = src.indexOf('{', i)
    let depth = 0
    for (let j = open; j < src.length; j++) {
      if (src[j] === '{') depth++
      if (src[j] === '}') { depth--; if (depth === 0) return src.slice(i, j + 1) }
    }
    throw new Error('extract failed ' + fnName)
  }
  const pickSrc = stripTs(extract('pickRates'))
  // fetchLiveRates depends on fetchWithTimeout + FETCH_TIMEOUT_MS — extract both.
  const fetchSrc = stripTs('const FETCH_TIMEOUT_MS = 8000;\n' + extract('fetchWithTimeout') + '\n' + extract('fetchLiveRates'))
  // pickRates needs CODES — provide it; fetchLiveRates needs pickRates + fetch
  const pickRates = new Function('CODES', `${pickSrc}; return pickRates;`)(['USD','EUR','GBP','PKR','INR','AED','CAD','AUD','JPY','CNY','SAR','TRY','BDT','NGN','KES'])
  check('pickRates(null) -> null', pickRates(null) === null)
  check('pickRates({}) -> null', pickRates({}) === null)
  check('pickRates({rates:null}) -> null', pickRates({ rates: null }) === null)
  check('pickRates drops negative/zero/string rates', (() => {
    const r = pickRates({ rates: { EUR: -1, GBP: 0, PKR: 'x', INR: 83.5 } })
    return r && r.EUR === undefined && r.GBP === undefined && r.PKR === undefined && r.INR === 83.5 && r.USD === 1
  })())
  check('pickRates with only USD -> null', pickRates({ rates: { USD: 1 } }) === null)
  check('pickRates valid keeps all', (() => { const r = pickRates({ rates: { EUR: 0.9, JPY: 149 } }); return r?.EUR === 0.9 && r?.JPY === 149 && r?.USD === 1 })())
  // fetchLiveRates with mocked fetch
  const mkFetch = (impl: (url: string) => any) => impl
  const runFetch = async (impl: any) => {
    const fn = new Function('fetch', 'pickRates', `${fetchSrc}; return fetchLiveRates();`)
    return fn(impl, pickRates)
  }
  const okJson = (rates: any) => async () => ({ ok: true, json: async () => ({ rates }) })
  const thrower = async () => { throw new Error('network down') }
  const badJson = async () => ({ ok: true, json: async () => { throw new SyntaxError('Unexpected token <') } })
  const http500 = async () => ({ ok: false, status: 500, json: async () => ({}) })
  const r1 = await runFetch(mkFetch(async (u: string) => u.includes('er-api') ? okJson({ EUR: 0.91, PKR: 276 })(u) : thrower()))
  check('fetch: er-api ok -> live rates', r1.EUR === 0.91)
  const r2 = await runFetch(mkFetch(async (u: string) => u.includes('er-api') ? thrower() : okJson({ EUR: 0.92 })(u)))
  check('fetch: er-api down -> Frankfurter fallback', r2.EUR === 0.92)
  const r3 = await runFetch(mkFetch(async (u: string) => u.includes('er-api') ? http500(u) : okJson({ EUR: 0.93 })(u)))
  check('fetch: er-api 500 -> Frankfurter fallback', r3.EUR === 0.93)
  const r4 = await runFetch(mkFetch(async (u: string) => u.includes('er-api') ? badJson(u) : okJson({ EUR: 0.94 })(u)))
  check('fetch: er-api malformed JSON -> Frankfurter fallback', r4.EUR === 0.94)
  const r5 = await runFetch(mkFetch(async (u: string) => u.includes('er-api') ? okJson({})(u) : okJson({ EUR: 0.95 })(u)))
  check('fetch: er-api ok but no rates -> Frankfurter', r5.EUR === 0.95)
  let threw = false
  try { await runFetch(mkFetch(async () => thrower())) } catch (e: any) { threw = true; console.log(`       both down -> throws: ${e.message}`) }
  check('fetch: both down -> throws (caller falls back to cache/fixed)', threw)
  let threw2 = false
  try { await runFetch(mkFetch(async (u: string) => u.includes('er-api') ? badJson(u) : badJson(u))) } catch (e: any) { threw2 = true; console.log(`       both malformed JSON -> throws: ${e.constructor.name}`) }
  check('fetch: both malformed JSON -> throws', threw2)
  // HANG test: fetch that never resolves — the 8s AbortController timeout
  // must abort it (both sources hang -> ~16s total, then it throws).
  const hangingFetch = async (_url: string, opts: any) => {
    return new Promise((_resolve, reject) => {
      const sig = opts?.signal
      if (sig) {
        if (sig.aborted) return reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
        sig.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })), { once: true })
      }
    })
  }
  const hangT0 = Date.now()
  let hangThrew = false, hangMs = 0
  try { await runFetch(hangingFetch) } catch (e: any) { hangThrew = true; hangMs = Date.now() - hangT0 }
  check('fetch: hung request aborts in ~16s (8s x 2 sources), not forever', hangThrew && hangMs >= 15000 && hangMs < 20000, `threw=${hangThrew} ms=${hangMs}`)
}

console.log('\n== 8. STORE — loadInitial (verbatim extraction) ==')
{
  const src = readFileSync('/home/hatch/workspace/monthly-budget-planner/app/src/state/store.tsx', 'utf8')
  function extract(fnName: string): string {
    let i = src.indexOf(`function ${fnName}(`)
    if (i < 0) throw new Error('extract failed')
    if (src.slice(Math.max(0, i - 6), i) === 'async ') i -= 6
    const open = src.indexOf('{', i)
    let depth = 0
    for (let j = open; j < src.length; j++) {
      if (src[j] === '{') depth++
      if (src[j] === '}') { depth--; if (depth === 0) return src.slice(i, j + 1) }
    }
    throw new Error('extract failed')
  }
  // loadInitial depends on module-level helpers — extract the whole closure.
  const grab = (name: string) => {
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
  const LANGUAGE_CODES = new Set((translations as any) && ['en', 'fr', 'es', 'nl', 'de', 'it', 'pt', 'ar', 'zh', 'hi', 'ur'])
  const PAYMENT_METHODS = new Set(['Cash', 'Card', 'Bank Transfer'])
  const makeLS = (value: string | null, throwing = false) => ({
    getItem: () => { if (throwing) throw new Error('denied'); return value },
    setItem: () => {},
  })
  // Import the real validation helpers for the extracted closure.
  const { isValidMonth, sanitizeAmount, sanitizeDay, safeInt, safeMoney, safeNonNegative, safeNumber, safeString } = await import('../src/utils/validation')
  const { isSupportedCurrency } = await import('../src/data/currencies')
  const { isColorScheme } = await import('../src/data/colorSchemes')
  const { uid } = await import('../src/utils/format')
  const load = (raw: string | null, throwing = false) => {
    const fn = new Function(
      'localStorage', 'demoData', 'STORAGE_KEY', 'LANGUAGE_CODES', 'PAYMENT_METHODS',
      'isValidMonth', 'isSupportedCurrency', 'sanitizeAmount', 'sanitizeDay',
      'safeInt', 'safeMoney', 'safeNonNegative', 'safeNumber', 'safeString', 'uid',
      'isColorScheme',
      `${loadSrc}; return loadInitial();`,
    )
    return fn(
      makeLS(raw, throwing), demoData, 'monthly-budget-planner-v1', LANGUAGE_CODES,
      PAYMENT_METHODS, isValidMonth, isSupportedCurrency, sanitizeAmount, sanitizeDay,
      safeInt, safeMoney, safeNonNegative, safeNumber, safeString, uid,
      isColorScheme,
    )
  }
  const good = load(JSON.stringify(demoData()))
  check('loadInitial: valid saved state loads', good.transactions.length === demoData().transactions.length)
  check('loadInitial: corrupt JSON -> demo data', load('{not json').transactions.length === demoData().transactions.length)
  check('loadInitial: localStorage throws -> demo data', load(null, true).transactions.length === demoData().transactions.length)
  check('loadInitial: null -> demo data', load(null).transactions.length === demoData().transactions.length)
  check('loadInitial: JSON array -> demo data', load('[1,2]').transactions.length === demoData().transactions.length)
  check('loadInitial: transactions:null -> demo data', load(JSON.stringify({ transactions: null })).transactions.length === demoData().transactions.length)
  check('loadInitial: unknown currency "XXX" -> USD (fixed)', load(JSON.stringify({ ...demoData(), settings: { language: 'en', billAlertDays: 7, currency: 'XXX' } })).settings.currency === 'USD')
  check('loadInitial: unknown language "xx" -> en (fixed)', load(JSON.stringify({ ...demoData(), settings: { language: 'xx', billAlertDays: 7, currency: 'USD' } })).settings.language === 'en')
  check('loadInitial: garbage month -> 2026-11 (fixed)', load(JSON.stringify({ ...demoData(), month: 'garbage' })).month === '2026-11')
  check('loadInitial: month 2026-13 -> 2026-11 (fixed)', load(JSON.stringify({ ...demoData(), month: '2026-13' })).month === '2026-11')
  check('loadInitial: bills:null -> demo bills array (fixed)', (() => {
    const s = load(JSON.stringify({ ...demoData(), bills: null }))
    return Array.isArray(s.bills) && s.bills.length === demoData().bills.length
  })())
  check('loadInitial: tx with missing amount dropped, totals finite (fixed)', (() => {
    const s = load(JSON.stringify({ ...demoData(), transactions: [{ id: 'x', name: 'bad', type: 'Expense', category: 'Food', date: '01', month: '2026-11' }] }))
    return s.transactions.length === 0 && totalExpenses(s.transactions) === 0
  })())
  check('loadInitial: old-schema tx migrated (currency/rate/payment)', (() => {
    const s = load(JSON.stringify({ ...demoData(), transactions: [{ id: 'x', name: 'old', type: 'Expense', amount: 5, category: 'Food', date: '01' }] }))
    const t0 = s.transactions[0]
    return t0.currency === 'USD' && t0.exchange_rate === 1 && t0.payment_method === 'Cash' && t0.month === '2026-11'
  })())
  check('loadInitial: settings missing -> defaults', (() => {
    const s = load(JSON.stringify({ ...demoData(), settings: undefined }))
    return s.settings.language === 'en' && s.settings.currency === 'USD' && s.settings.billAlertDays === 7
  })())
}

console.log('\n== SUMMARY ==')
console.log(`PASS: ${pass}  FAIL: ${fail}  EXPECTED-CRASHES-CONFIRMED: ${crash}`)
if (findings.length) { console.log('\nFINDINGS:'); findings.forEach((f) => console.log(' - ' + f)) }
