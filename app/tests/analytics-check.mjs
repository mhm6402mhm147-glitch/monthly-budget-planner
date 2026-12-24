// Analytics parity check: expected values were produced by running the
// Python original (src/analytics.py analyze()) on the same rows.
// Run: node tests/analytics-check.mjs
import assert from 'node:assert/strict';
import { analyze, monthShift, roundHalfEven } from '../src/utils/analytics.ts';

const row = (id, name, type, amount, category, date) => ({ id: String(id), name, type, amount, category, date });

// Demo data, month 2026-12, today 2026-12-24.
const demo = [
  row(1, 'Paycheck', 'Income', 320000, '', '2026-12-01'),
  row(2, 'Freelance work', 'Income', 35000, '', '2026-12-12'),
  row(3, 'Rent', 'Expense', 105000, 'Housing', '2026-12-03'),
  row(4, 'Grocery shops', 'Expense', 34550, 'Groceries', '2026-12-08'),
  row(5, 'Utility bills', 'Expense', 16223, 'Utilities', '2026-12-10'),
  row(6, 'Fuel and transit', 'Expense', 16000, 'Transport', '2026-12-14'),
  row(7, 'Monthly subscriptions', 'Expense', 31927, 'Subscriptions', '2026-12-16'),
  row(8, 'Personal spending', 'Expense', 9400, 'Personal', '2026-12-18'),
];
const demoResult = analyze(demo, '2026-12', '2026-12-24');
assert.deepEqual(demoResult.categories, [
  ['Housing', 105000],
  ['Groceries', 34550],
  ['Subscriptions', 31927],
  ['Utilities', 16223],
  ['Transport', 16000],
  ['Personal', 9400],
]);
assert.equal(demoResult.burn, 8879); // 213100 elapsed / 24 days
assert.equal(demoResult.monthOverMonth, null);
assert.deepEqual(demoResult.anomalies, []);
assert.deepEqual(demoResult.forecast, [355000, 213100, 141900]); // fallback baseline
assert.equal(demoResult.forecastMonth, '2027-01');

// Synthetic multi-month: prior month, anomaly threshold, future-dated row
// excluded from burn but included in totals, 3-month forecast mean.
const rows = [];
let id = 0;
for (const [month, income, expense] of [
  ['2026-09', 100000, 60000],
  ['2026-10', 110001, 61001],
  ['2026-11', 120000, 62000],
  ['2026-12', 130000, 70000],
]) {
  rows.push(row(++id, 'Pay', 'Income', income, '', month + '-01'));
  rows.push(row(++id, 'Rent', 'Expense', expense, 'Housing', month + '-02'));
}
for (const [amount, day] of [[1000, 3], [1100, 4], [900, 5], [5000, 6], [4999, 7]]) {
  rows.push(row(++id, 'Food' + amount, 'Expense', amount, 'Food', `2026-12-0${day}`));
}
rows.push(row(++id, 'Future', 'Expense', 20000, 'Travel', '2026-12-20'));

const synthetic = analyze(rows, '2026-12', '2026-12-10');
assert.deepEqual(synthetic.categories, [['Housing', 70000], ['Travel', 20000], ['Food', 12999]]);
assert.equal(synthetic.burn, 8300); // (70000 + 12999) / 10, future row excluded
assert.deepEqual(synthetic.monthOverMonth, [10000, 40999, -30999]);
assert.deepEqual(synthetic.anomalies.map((entry) => entry.name), ['Food5000']);
assert.deepEqual(synthetic.forecast, [110000, 61000, 49000]);
assert.equal(synthetic.forecastMonth, '2027-01');

const past = analyze(rows, '2026-11', '2026-12-10');
assert.equal(past.burn, 2067); // 62000 / 30 days
assert.deepEqual(past.monthOverMonth, [9999, 999, 9000]);
assert.deepEqual(past.forecast, [110000, 61000, 49000]);

const future = analyze(rows, '2027-02', '2026-12-10');
assert.equal(future.burn, null);
assert.equal(future.monthOverMonth, null);
assert.deepEqual(future.forecast, [110000, 61000, 49000]);
assert.equal(future.forecastMonth, '2027-03');

const empty = analyze([], '2026-12', '2026-12-10');
assert.equal(empty.burn, 0);
assert.equal(empty.forecast, null);

// Python round-half-to-even, as in the original.
assert.equal(roundHalfEven(2.5), 2);
assert.equal(roundHalfEven(3.5), 4);
assert.equal(analyze([row(1, 'x', 'Expense', 25, 'A', '2026-12-01')], '2026-12', '2026-12-10').burn, 2);
assert.equal(analyze([row(1, 'x', 'Expense', 35, 'A', '2026-12-01')], '2026-12', '2026-12-10').burn, 4);

assert.equal(monthShift('2026-12', 1), '2027-01');
assert.equal(monthShift('2026-01', -1), '2025-12');

console.log('Analytics parity check PASS: demo + synthetic values match the Python original.');
