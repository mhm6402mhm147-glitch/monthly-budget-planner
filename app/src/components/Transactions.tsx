import { useState } from 'react';
import { planner, usePlanner } from '../state/store';
import presets from '../data/transactionCategories.json';
import type { Transaction } from '../types';
import { categoryOf, monthly, sumBy } from '../utils/calculations';
import { entryDate } from '../utils/format';
import { useRecordEditor, type Field } from './RecordEditor';
import { Cards, Heading, Panel, Table, useUI } from './ui';

export function Transactions({ openNew = false }: { openNew?: boolean }) {
  const { data, profile } = usePlanner();
  const { t, money, month, date, number, moneyInput } = useUI();
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const defaults: Transaction = {
    id: '',
    name: '',
    amount: 0,
    date: entryDate(data.month),
    type: 'Expense',
    category: '',
  };
  const editor = useRecordEditor('transactions', 'Transaction', openNew ? defaults : undefined);
  const { entries, income, expenses, net } = monthly(data);
  const needle = query.trim().toLocaleLowerCase(data.settings.language);
  const groups = [...new Set(entries.map(categoryOf))].sort((a, b) => t(a).localeCompare(t(b), data.settings.language));
  const group = groups.includes(category) ? category : '';
  const matches = entries.filter((entry) => {
    const key = categoryOf(entry);
    return (
      (!type || type === entry.type) &&
      (!group || group === key) &&
      [
        entry.name,
        key,
        t(key),
        entry.date,
        date(entry.date),
        t(entry.type),
        money(entry.amount),
        moneyInput(entry.amount),
      ].some((value) => value.toLocaleLowerCase(data.settings.language).includes(needle))
    );
  });
  const named = [...new Set([
    ...presets[profile.type],
    ...(data.customCategories ?? []),
    ...data.budgets.map(item => item.name),
    ...data.transactions.map(item => item.category),
  ].filter(Boolean))].sort((a, b) => t(a).localeCompare(t(b), data.settings.language));
  function addCategory(name: string) {
    const entered = name.toLocaleLowerCase(data.settings.language);
    const existing = named.find(item => [item, t(item)].some(
      label => label.toLocaleLowerCase(data.settings.language) === entered,
    ));
    if (existing) return existing;
    planner.addCategory(name);
    return name;
  }
  const fields: Field<Transaction>[] = [
    { key: 'name', label: 'Description' },
    { key: 'type', label: 'Type', kind: 'select', choices: ['Expense', 'Income'] },
    { key: 'amount', label: 'Amount ($)', kind: 'money', min: 0.01 },
    { key: 'date', label: 'Date', kind: 'date' },
    { key: 'category', label: 'Category', kind: 'select', required: false, choices: named, addChoice: addCategory },
  ];
  return (
    <>
      <Heading title={t('Transactions')} detail={month(data.month) + ' · ' + t('Record income and expenses')} />
      <Cards
        items={[
          { label: t('Income'), value: money(income) },
          { label: t('Expenses'), value: money(expenses) },
          { label: t(net < 0 ? 'Debt owed' : 'Net'), value: money(Math.abs(net)), accent: true, detail: net < 0 ? t('Monthly cash-flow shortfall') : undefined },
        ]}
      />
      <Panel title={t('Transaction history')} action={editor.add(defaults)}>
        <div className="filters">
          <label>
            {t('Search')}
            <input
              type="search"
              value={query}
              placeholder={t('Description, date, or amount')}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="field">
            <label htmlFor="filter-type">{t('Type')}</label>
            <select id="filter-type" value={type} onChange={(event) => setType(event.target.value)}>
              <option value="">{t('All types')}</option>
              <option value="Income">{t('Income')}</option>
              <option value="Expense">{t('Expense')}</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="filter-category">{t('Category')}</label>
            <select id="filter-category" value={group} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{t('All categories')}</option>
              {groups.map((key) => (
                <option key={key} value={key}>
                  {t(key)}
                </option>
              ))}
            </select>
          </div>
          <button
            className="btn small"
            onClick={() => {
              setQuery('');
              setType('');
              setCategory('');
            }}
          >
            {t('Clear filters')}
          </button>
        </div>
        <p className="entry-summary" role="status">
          {t('{shown} of {all} transactions · Filtered net {net}', {
            shown: number(matches.length),
            all: number(entries.length),
            net: money(sumBy(matches, (entry) => (entry.type === 'Income' ? entry.amount : -entry.amount))),
          })}
        </p>
        <Table
          columns={['Date', 'Description', 'Category', 'Amount', 'Actions'].map((label) => t(label))}
          empty={
            entries.length ? t('No transactions match these filters.') : t('No transactions recorded for this month.')
          }
          rows={matches.map((entry) => ({
            id: entry.id,
            cells: [
              date(entry.date),
              entry.name,
              t(categoryOf(entry)),
              <b className={entry.type === 'Income' ? 'money good' : 'money'}>
                {entry.type === 'Income' ? '+' : '−'}
                {money(entry.amount)}
              </b>,
              entry.linked ? t('Managed in its source section') : editor.actions(entry),
            ],
          }))}
        />
      </Panel>
      {editor.editor(fields)}
    </>
  );
}
