// Gap-closure + harsh-condition checks against the real modules.
// Run after `npm ci`:  node tests/gaps-check.mjs
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';

// localStorage stub (with a quota-failure switch) before app modules load.
const backing = new Map();
let quotaFail = false;
globalThis.localStorage = {
  getItem: (k) => (backing.has(k) ? backing.get(k) : null),
  setItem: (k, v) => { if (quotaFail) throw new Error('QuotaExceededError'); backing.set(k, String(v)); },
  removeItem: (k) => backing.delete(k),
};
Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
globalThis.window = { addEventListener() {}, location: { protocol: 'https:' } };

const server = await createServer({
  root: fileURLToPath(new URL('..', import.meta.url)),
  logLevel: 'silent',
  server: { middlewareMode: true },
});
try {
  const calc = await server.ssrLoadModule('/src/utils/calculations.ts');
  const currency = await server.ssrLoadModule('/src/utils/currency.ts');
  const rates = await server.ssrLoadModule('/src/state/exchangeRates.ts');
  const transfer = await server.ssrLoadModule('/src/state/transfer.ts');
  const brazil = await server.ssrLoadModule('/src/utils/brazilTax.ts');
  const analytics = await server.ssrLoadModule('/src/utils/analytics.ts');
  const store = await server.ssrLoadModule('/src/state/store.ts');

  // --- 1a/1b: bundled offline estimates + staleness limit ---
  assert.equal(currency.currencies.length, 154);
  for (const code of currency.currencies) {
    assert.ok(Number.isFinite(currency.fixedRates[code]) && currency.fixedRates[code] > 0, `fallback rate for ${code}`);
  }
  // First run, nothing ever downloaded: conversion still works, labelled estimate.
  let quote = rates.conversionQuote('USD', 'PKR');
  assert.equal(quote.rate, 280); assert.equal(quote.estimate, true); assert.equal(quote.timestamp, undefined);
  quote = rates.conversionQuote('PKR', 'USD');
  assert.ok(Math.abs(quote.rate - 1 / 280) < 1e-12); assert.equal(quote.estimate, true);
  quote = rates.conversionQuote('EUR', 'JPY'); // exotic pair, both estimates
  assert.ok(Math.abs(quote.rate - 150 / 0.86) < 1e-9); assert.equal(quote.estimate, true);
  assert.equal(rates.maxCachedQuoteAgeMs, 30 * 24 * 3600 * 1000);

  // --- 1d: exact remaining-months target math ---
  assert.equal(calc.monthlyTarget(80000, '2027-02', '2026-12'), 40000); // 2 months out: 400, not 267
  assert.equal(calc.monthlyTarget(80000, '2027-01', '2026-12'), 80000); // next month: due in full
  assert.equal(calc.monthlyTarget(80000, '2026-12', '2026-12'), 80000); // deadline this month
  assert.equal(calc.monthlyTarget(80000, '2026-06', '2026-12'), 80000); // past deadline: due now
  assert.equal(calc.monthlyTarget(0, '2027-06', '2026-12'), 0);
  assert.equal(calc.monthlyTarget(-5000, '2027-06', '2026-12'), 0); // overfunded goal
  assert.equal(calc.monthlyTarget(100001, '2027-03', '2026-12'), 33334); // ceil, never short
  assert.equal(calc.monthlyTarget(80000, undefined, '2026-12'), 0);
  assert.equal(calc.monthsUntil('2028-02', '2027-12'), 2); // leap-year boundary
  assert.equal(calc.dueDate(31, '2028-02'), '2028-02-29'); // leap Feb
  assert.equal(calc.dueDate(31, '2027-02'), '2027-02-28');
  assert.equal(calc.dueDate(31, '2026-04'), '2026-04-30');

  // --- 1c: negative net / target-plan consistency ---
  const empty = {
    month: '2026-12', transactions: [], budgets: [], bills: [], subscriptions: [],
    debts: [], goals: [], assets: [], paychecks: [], weeks: [], paidBills: {},
    settings: { language: 'en', currency: 'USD', billLeadDays: 7 },
  };
  assert.deepEqual(calc.monthly(empty), { entries: [], income: 0, expenses: 0, net: 0, savingsRate: null });
  const shortfallState = {
    ...empty,
    transactions: [
      { id: '1', date: '2026-12-01', type: 'Income', category: '', name: 'Pay', amount: 100000 },
      { id: '2', date: '2026-12-02', type: 'Expense', category: 'Housing', name: 'Rent', amount: 150000 },
    ],
    goals: [{ id: 'g', name: 'Goal', amount: 0, target: 80000, deadline: '2027-02' }],
    debts: [{ id: 'd', name: 'Loan', amount: 60000, target: 60000, deadline: '2027-02' }],
  };
  const plan = calc.plannedTargets(shortfallState);
  assert.equal(plan.net, -50000);
  assert.equal(plan.savings, 40000); assert.equal(plan.debt, 30000);
  assert.equal(plan.available, plan.net - plan.savings - plan.debt); // equation holds exactly
  assert.equal(plan.available, -120000);

  // Huge numbers stay exact within safe-integer minor units.
  const huge = { ...empty, transactions: [
    { id: '1', date: '2026-12-01', type: 'Income', category: '', name: 'Big', amount: 100_000_000_000 },
    { id: '2', date: '2026-12-31', type: 'Expense', category: 'X', name: 'Big out', amount: 99_999_999_999 },
  ] };
  assert.equal(calc.monthly(huge).net, 1);
  assert.equal(calc.monthlyTarget(100_000_000_000, '2027-12', '2026-12'), 8333333334);

  // --- Brazil exact values ---
  const sp = brazil.brazilStates.find((s) => s.abbreviation === 'SP');
  const ma = brazil.brazilStates.find((s) => s.abbreviation === 'MA');
  assert.equal(brazil.brazilStates.length, 27);
  assert.equal(sp.icmsBps, 1800); assert.equal(ma.icmsBps, 2300);
  assert.equal(brazil.estimateBrazilTax(10000, sp.icmsBps, 'noncumulative').total, 2558); // $25.58
  assert.equal(brazil.estimateBrazilTax(10000, ma.icmsBps, 'noncumulative').total, 3012); // $30.12
  assert.equal(brazil.estimateBrazilTax(10000, 1800, 'noncumulative', 1000).total, 3466); // IPI case $34.66
  assert.equal(brazil.estimateBrazilTax(10000, 10000, 'noncumulative').total, 10000); // 100% local
  assert.equal(brazil.estimateBrazilTax(0, 1800, 'noncumulative').total, 0);

  // --- CSV harsh cases: corrupt input rejected, exact PKR preserved ---
  const good = transfer.fromCsv(
    'date,type,category,name,amount,currency,payment_method\r\n2026-12-05,Expense,Food,"Tea, green",2000.00,PKR,Cash', 'PKR');
  assert.equal(good[0].amount, 200000); // 2000 PKR stored exactly
  assert.equal(good[0].paymentMethod, 'Cash');
  for (const bad of [
    'date,type,category,name,amount,currency\n2026-02-30,Expense,Food,X,1.00,PKR', // impossible date
    'date,type,category,name,amount,currency\n2026-12-05,Expense,Food,X,-5.00,PKR', // negative
    'date,type,category,name,amount,currency\n2026-12-05,Expense,Food,X,1.005,PKR', // 3 decimals
    'date,type,category,name,amount,currency\n2026-12-05,Expense,Food,X,1.00,USD', // wrong currency
    'date,type,category,name,amount,currency\n2026-12-05,Expense,Food,"unclosed,1.00,PKR',
    'wrong,header\n2026-12-05,Expense,Food,X,1.00,PKR',
    '',
  ]) assert.throws(() => transfer.fromCsv(bad, 'PKR'), undefined, `CSV rejected: ${bad.slice(0, 40)}`);
  const roundTrip = transfer.fromCsv(transfer.toCsv(good, 'PKR'), 'PKR');
  assert.equal(roundTrip[0].amount, 200000); assert.equal(roundTrip[0].name, 'Tea, green');

  // --- Store harsh cases: corrupt JSON import loses nothing; quota message ---
  const before = store.planner.exportWorkspace();
  for (const bad of ['{not json', '{"format":"budget-profiles-v2","profiles":[]}',
                     '{"format":"budget-profiles-v2","profiles":[{"id":"x"}]}', '[]', 'null', '"text"']) {
    assert.throws(() => store.planner.importWorkspace(bad), undefined, `JSON rejected: ${bad.slice(0, 30)}`);
    assert.equal(store.planner.exportWorkspace(), before, 'workspace unchanged after corrupt import');
  }
  // Currency conversion round-trip at the offline estimate rate.
  store.planner.convertCurrency('PKR', 'USD', 280);
  let ws = JSON.parse(store.planner.exportWorkspace());
  let demo = ws.profiles.find((p) => p.id === ws.active);
  assert.equal(demo.data.settings.currency, 'PKR');
  const pkrIncome = demo.data.transactions.filter((t) => t.type === 'Income')
    .reduce((sum, t) => sum + t.amount, 0);
  assert.equal(pkrIncome, 355000 * 280);
  store.planner.convertCurrency('USD', 'PKR', 1 / 280);
  ws = JSON.parse(store.planner.exportWorkspace());
  demo = ws.profiles.find((p) => p.id === ws.active);
  assert.equal(demo.data.transactions.filter((t) => t.type === 'Income')
    .reduce((sum, t) => sum + t.amount, 0), 355000); // exact round-trip
  // Overflow conversion is refused without changing data.
  const beforeOverflow = store.planner.exportWorkspace();
  assert.throws(() => store.planner.convertCurrency('PKR', 'USD', 1e9));
  assert.equal(store.planner.exportWorkspace(), beforeOverflow);
  // Storage quota failure: change applies in memory, status says temporary.
  quotaFail = true;
  store.planner.setLeadDays(9);
  assert.equal(store.storageStatus(), 'Storage unavailable. Changes are temporary.');
  quotaFail = false;
  store.planner.setLeadDays(7);
  assert.equal(store.storageStatus(), 'Saved in this browser');

  // --- Analytics boundaries ---
  assert.equal(analytics.analyze([], '2026-12', '2026-12-24').burn, 0);
  assert.equal(analytics.analyze([], '2027-06', '2026-12-24').burn, null); // future month
  const leap = analytics.analyze(
    [{ id: '1', name: 'Rent', type: 'Expense', amount: 290000, category: 'Housing', date: '2028-02-01' }],
    '2028-02', '2028-03-01');
  assert.equal(leap.burn, 10000); // past leap February: 290000 / 29 days

  console.log('gaps-check: ALL PASS');
} finally {
  await server.close();
}
