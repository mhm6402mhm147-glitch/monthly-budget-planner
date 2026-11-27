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
import type { AppState, ProfilesModel, RecurringRule, Transaction } from '../src/types'
import {
  appStateFromModel, applyAppStateToModel, createProfile, demoModel,
  modelFromAppState, profileDataFromState, sanitizeModel,
} from '../src/state/profiles'
import { isPresetId, PRESETS, presetKind, seedPreset } from '../src/data/presets'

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

// --- Extract the real model reducer (profiles layer) the same way. ---
function extractModelReducer(): (model: ProfilesModel, action: any) => ProfilesModel {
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
  const closureSrc = stripTs(grab('modelReducer'))
  return new Function(
    'sanitizeModel', 'createProfile', 'appStateFromModel', 'applyAppStateToModel',
    'profileDataFromState', 'seedPreset', 'isPresetId', 'presetKind',
    'isSupportedCurrency', 'demoData', 'reducer',
    `${closureSrc}; return modelReducer;`,
  )(sanitizeModel, createProfile, appStateFromModel, applyAppStateToModel,
    profileDataFromState, seedPreset, isPresetId, presetKind,
    isSupportedCurrency, demoData, reducer)
}

const modelReducer = extractModelReducer()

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

console.log('\n== 4. JSON BACKUP / RESTORE (v2 model) ==')
{
  // Backups are now at model level (all profiles), version 2.
  const model = demoModel()
  const json = buildBackup(model)
  const parsed = JSON.parse(json)
  check('backup version is 2', parsed.version === 2)
  const active = parsed.model.profiles.find((p: any) => p.id === parsed.model.activeProfileId)
  check('backup carries profiles + recurring rules + global settings', Array.isArray(parsed.model.profiles) && Array.isArray(active.data.recurringRules) && active.currency === 'USD' && parsed.model.settings.language === 'en')
  check('backup carries previous-year history', active.data.previousYear.months.length === 12)
  const roundTrip = parseBackup(json)
  check('own backup parses', roundTrip.ok === true)
  if (roundTrip.ok) {
    const m = roundTrip.model
    const a = m.profiles.find((p) => p.id === m.activeProfileId)!
    check('round trip keeps Nov totals', totalIncome(inMonth(a.data.transactions, '2026-11')) === 3550)
    check('round trip keeps history', a.data.previousYear.months.length === 12)
  }
  check('corrupt JSON rejected', parseBackup('{not json').ok === false)
  check('empty file rejected', parseBackup('').ok === false)
  check('wrong version rejected', parseBackup(JSON.stringify({ ...parsed, version: 99 })).ok === false)
  check('missing model rejected', parseBackup(JSON.stringify({ version: 2 })).ok === false)
  // v1 compat: a v1 backup becomes a one-profile model.
  const v1 = parseBackup(JSON.stringify({ version: 1, state: demoData() }))
  check('v1 backup accepted as one-profile model', v1.ok === true && v1.model.profiles.length === 1)
  if (v1.ok) {
    check('v1 model keeps Nov totals', totalIncome(inMonth(v1.model.profiles[0].data.transactions, '2026-11')) === 3550)
  }
  const badRow = { id: 'x', name: 'bad', type: 'Expense', category: 'Food', date: '01', month: '2026-11' }
  check('transactions not an array rejected', parseBackup(JSON.stringify({ version: 2, model: { ...parsed.model, profiles: [{ ...parsed.model.profiles[0], data: { ...active.data, transactions: 'x' } }] } })).ok === false)
  check('bad transaction row rejects whole file', parseBackup(JSON.stringify({ version: 2, model: { ...parsed.model, profiles: [{ ...parsed.model.profiles[0], data: { ...active.data, transactions: [badRow] } }] } })).ok === false)
  check('duplicate ids rejected', parseBackup(JSON.stringify({ version: 2, model: { ...parsed.model, profiles: [{ ...parsed.model.profiles[0], data: { ...active.data, transactions: [active.data.transactions[0], active.data.transactions[0]] } }] } })).ok === false)
  // A rejected import must leave state untouched: parseBackup alone
  // never mutates its input, and RESTORE_MODEL ignores bad payloads.
  const before = JSON.stringify(model)
  parseBackup('{bad')
  check('failed parse leaves input untouched', JSON.stringify(model) === before)
  const emptied = modelReducer(model, { type: 'CLEAR_ALL' })
  const restored = modelReducer(emptied, { type: 'RESTORE_MODEL', model: (parseBackup(json) as { ok: true; model: ProfilesModel }).model })
  check('RESTORE_MODEL replaces model', restored.profiles[0].data.transactions.length === model.profiles[0].data.transactions.length)
  const hostile = modelReducer(model, { type: 'RESTORE_MODEL', model: { profiles: 'nope' } as unknown as ProfilesModel })
  check('hostile RESTORE_MODEL payload ignored', hostile === model)
  const hostileState = reducer(demoData(), { type: 'RESTORE_STATE', state: { transactions: 'nope' } as unknown as AppState })
  check('hostile RESTORE_STATE payload ignored', hostileState.transactions.length === demoData().transactions.length)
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
    const parsed = parseBackup(buildBackup(modelFromAppState(st)))
    return parsed.ok && parsed.model.settings.colorScheme === 'ocean'
  })())
  check('backup with unknown scheme falls back to teal-gold', (() => {
    const st = demoData()
    const raw = JSON.parse(buildBackup(modelFromAppState(st))) as any
    raw.model.settings.colorScheme = 'neon'
    const parsed = parseBackup(JSON.stringify(raw))
    return parsed.ok && parsed.model.settings.colorScheme === 'teal-gold'
  })())
  check('new i18n keys present in all 11 languages', (() => {
    const keys = ['searchCurrencies', 'noCurrencyMatch', 'rateUnavailableUsd', 'colorScheme'] as const
    return LANGS.every((l) => keys.every((k) => !!translations[l.code]?.[k]))
  })())
}

console.log('\n== 8. PROFILES + PRESETS ==')
{
  const demo = demoData()
  // Migration: existing single-profile data becomes the default
  // Personal profile, totals untouched.
  const migrated = modelFromAppState(demo)
  check('migration keeps one Personal profile', migrated.profiles.length === 1 && migrated.profiles[0].kind === 'personal' && migrated.profiles[0].preset === 'personal')
  check('migration keeps Nov totals', totalIncome(inMonth(migrated.profiles[0].data.transactions, '2026-11')) === 3550 && totalExpenses(inMonth(migrated.profiles[0].data.transactions, '2026-11')) === 2131)
  check('migration keeps currency + language', migrated.profiles[0].currency === 'USD' && migrated.settings.language === demo.settings.language)
  check('demoModel matches migration', demoModel().profiles[0].data.transactions.length === demo.transactions.length)
  // Create + switch isolation: a transaction added to profile 2 must
  // never show up in profile 1, and switching back restores it.
  let m = demoModel()
  m = modelReducer(m, { type: 'CREATE_PROFILE', name: 'Family', kind: 'family', preset: 'family', currency: 'PKR' })
  check('create profile switches to it', m.profiles.length === 2 && m.activeProfileId === m.profiles[1].id && m.profiles[1].currency === 'PKR')
  const familyId = m.profiles[1].id
  const before = m
  m = modelReducer(m, { type: 'ADD_TRANSACTION', tx: tx({ id: 'fam-1', name: 'Groceries', amount: 500, category: 'Groceries' }) as any })
  const famView = appStateFromModel(m)
  check('family profile has only its own transaction', famView.transactions.length === 1 && famView.transactions[0].name === 'Groceries')
  check('family view currency is PKR', famView.settings.currency === 'PKR')
  check('adding to family does not mutate the previous model', before.profiles[1].data.transactions.length === 0)
  m = modelReducer(m, { type: 'SWITCH_PROFILE', id: 'profile-default' })
  const backView = appStateFromModel(m)
  check('switching back restores Personal untouched', totalIncome(inMonth(backView.transactions, '2026-11')) === 3550 && backView.settings.currency === 'USD' && !backView.transactions.some((t) => t.id === 'fam-1'))
  // Switching to an unknown id is a no-op.
  check('switch to unknown id ignored', modelReducer(m, { type: 'SWITCH_PROFILE', id: 'nope' }) === m)
  // Rename (blank name ignored) and delete.
  m = modelReducer(m, { type: 'RENAME_PROFILE', id: familyId, name: '  ' })
  check('blank rename ignored', m.profiles.find((p) => p.id === familyId)?.name === 'Family')
  m = modelReducer(m, { type: 'RENAME_PROFILE', id: familyId, name: 'Our Family' })
  check('rename works', m.profiles.find((p) => p.id === familyId)?.name === 'Our Family')
  // Delete the active profile: active falls back to the first one.
  m = modelReducer(m, { type: 'SWITCH_PROFILE', id: familyId })
  m = modelReducer(m, { type: 'DELETE_PROFILE', id: familyId })
  check('delete removes only that profile', m.profiles.length === 1 && m.profiles[0].id === 'profile-default' && m.activeProfileId === 'profile-default')
  check('deleted profile data is gone', !m.profiles.some((p) => p.id === familyId))
  // The last profile can never be deleted.
  check('cannot delete the last profile', modelReducer(m, { type: 'DELETE_PROFILE', id: 'profile-default' }) === m)
  check('delete unknown id ignored', modelReducer(m, { type: 'DELETE_PROFILE', id: 'nope' }) === m)
  // RESET_DEMO re-seeds the active profile's own preset; the default
  // profile restores the demo data (with transactions).
  let m2 = modelReducer(demoModel(), { type: 'CREATE_PROFILE', name: 'Wed', kind: 'family', preset: 'wedding', currency: 'USD' })
  m2 = modelReducer(m2, { type: 'ADD_TRANSACTION', tx: tx({ id: 'w-1', name: 'Deposit', amount: 100, category: 'Venue' }) as any })
  m2 = modelReducer(m2, { type: 'RESET_DEMO' })
  check('RESET_DEMO re-seeds wedding preset (no transactions)', appStateFromModel(m2).transactions.length === 0 && appStateFromModel(m2).budgets.some((b) => b.name === 'Venue' && b.amount === 8300))
  m2 = modelReducer(m2, { type: 'SWITCH_PROFILE', id: 'profile-default' })
  m2 = modelReducer(m2, { type: 'RESET_DEMO' })
  check('RESET_DEMO restores default demo data', totalIncome(inMonth(appStateFromModel(m2).transactions, '2026-11')) === 3550)
  // Corrupt profile data falls back safely, never crashes.
  check('sanitizeModel null on garbage', sanitizeModel(null) === null && sanitizeModel({ profiles: [] }) === null && sanitizeModel('x') === null)
  const corrupt = sanitizeModel({ profiles: [{ id: 'c1', name: 'Broken', data: 'not-an-object' }], activeProfileId: 'c1', settings: {} })
  check('corrupt profile data falls back to a seed', corrupt !== null && corrupt!.profiles[0].data.transactions.length === 0 && corrupt!.activeProfileId === 'c1')
  const dupes = sanitizeModel({ profiles: [{ id: 'd', name: 'A' }, { id: 'd', name: 'B' }], activeProfileId: 'd', settings: {} })
  check('duplicate profile ids deduped', dupes !== null && dupes!.profiles.length === 1)
  const badActive = sanitizeModel({ profiles: [{ id: 'a', name: 'A' }], activeProfileId: 'missing', settings: {} })
  check('unknown active id falls back to first profile', badActive !== null && badActive!.activeProfileId === 'a')
  const badKind = createProfile('X', 'wedding', 'USD', 'nonsense' as any)
  check('createProfile with bad kind falls back to preset kind', badKind.kind === 'family')
  // Presets: all seven seed structure, no transactions.
  check('7 presets listed', PRESETS.length === 7, `got ${PRESETS.length}`)
  for (const p of PRESETS) {
    const seeded = seedPreset(p.id, profileDataFromState(demo))
    check(`preset ${p.id} seeds no transactions`, seeded.transactions.length === 0)
    check(`preset ${p.id} has a kind + labels`, !!p.kind && !!p.labelKey && !!p.descKey)
  }
  const wedding = seedPreset('wedding', profileDataFromState(demo))
  const weddingTotal = wedding.budgets.reduce((s, b) => s + b.amount, 0)
  check('wedding preset budgets sum to 30750', weddingTotal === 30750, `got ${weddingTotal}`)
  check('wedding preset has wedding goal 30750', wedding.goals.some((g) => g.name === 'Wedding fund' && g.target === 30750))
  const yearly = seedPreset('yearly-saving', profileDataFromState(demo))
  check('yearly-saving preset has 52-week fund 1378', yearly.goals.some((g) => g.target === 1378))
  const blank = seedPreset('blank', profileDataFromState(demo))
  check('blank preset is empty', blank.budgets.length === 0 && blank.bills.length === 0 && blank.goals.length === 0 && blank.subscriptions.length === 0)
  const personal = seedPreset('personal', profileDataFromState(demo))
  check('personal preset mirrors demo structure', personal.budgets.length === demo.budgets.length && personal.bills.length === demo.bills.length && personal.goals.length === demo.goals.length)
  check('isPresetId rejects garbage', isPresetId('nonsense') === false && isPresetId('wedding') === true)
  check('presetKind maps wedding -> family', presetKind('wedding') === 'family' && presetKind('organization') === 'organization' && presetKind('blank') === 'custom')
  // i18n: the 33 profile/preset keys exist in all 11 languages.
  const profileKeys = ['profiles', 'profileName', 'newProfile', 'createProfile', 'switchProfile', 'renameProfile', 'deleteProfile', 'confirmDeleteProfile', 'cannotDeleteLastProfile', 'profileKind', 'kindPersonal', 'kindFamily', 'kindOrganization', 'kindCustom', 'preset', 'choosePreset', 'presetPersonal', 'presetFamily', 'presetOrganization', 'presetWedding', 'presetYearlySaving', 'presetGoalSaving', 'presetBlank', 'presetPersonalDesc', 'presetFamilyDesc', 'presetOrganizationDesc', 'presetWeddingDesc', 'presetYearlySavingDesc', 'presetGoalSavingDesc', 'presetBlankDesc', 'activeProfile', 'enterProfileName', 'currencyPerProfile'] as const
  let missing = 0
  for (const l of LANGS) {
    for (const k of profileKeys) {
      if (!translations[l.code]?.[k]) { missing++; console.log(`  FAIL  missing ${l.code}.${k}`) }
    }
  }
  check('all profile keys present in all 11 languages', missing === 0, `${missing} missing`)
  check('model survives backup round-trip with 2 profiles', (() => {
    const mm = modelReducer(demoModel(), { type: 'CREATE_PROFILE', name: 'Biz', kind: 'organization', preset: 'organization', currency: 'EUR' })
    const parsed = parseBackup(buildBackup(mm))
    return parsed.ok && parsed.model.profiles.length === 2 && parsed.model.profiles[1].currency === 'EUR' && parsed.model.activeProfileId === mm.activeProfileId
  })())
}

console.log('\n== SUMMARY ==')
console.log(`PASS: ${pass}  FAIL: ${fail}`)
if (findings.length) { console.log('\nFINDINGS:'); findings.forEach((f) => console.log(' - ' + f)) }
process.exit(fail ? 1 : 0)
