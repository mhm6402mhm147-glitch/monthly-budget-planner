import { TargetPlan } from './TargetPlan';
import type { Paycheck } from '../types';
import { usePlanner } from '../state/store';
import { allocated, inMonth, sumBy, totalAmount } from '../utils/calculations';
import { entryDate } from '../utils/format';
import { useRecordEditor, type Field } from './RecordEditor';
import { Cards, Heading, Panel, Table, useUI } from './ui';

const fields: Field<Paycheck>[] = [
  { key: 'name', label: 'Description' },
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'amount', label: 'Take-home pay ($)', kind: 'money', min: 0.01 },
  { key: 'essentials', label: 'Essentials ($)', kind: 'money' },
  { key: 'savings', label: 'Savings ($)', kind: 'money' },
  { key: 'other', label: 'Other spending ($)', kind: 'money' },
];

export function PaycheckPlanner() {
  const { data } = usePlanner();
  const { t, money, month, date } = useUI();
  const editor = useRecordEditor('paychecks', 'Paycheck');
  const entries = inMonth(data.paychecks, data.month).sort((a, b) => a.date.localeCompare(b.date));
  const expected = totalAmount(entries);
  const assigned = sumBy(entries, allocated);

  return (
    <>
      <Heading
        title={t('Paycheck Planner')}
        detail={month(data.month) + ' · ' + t('Plan how to allocate each paycheck.')}
      />
      <Cards
        items={[
          { label: t('Expected pay'), value: money(expected) },
          { label: t('Allocated'), value: money(assigned) },
          { label: t('Unallocated'), value: money(expected - assigned), accent: true },
        ]}
      />
      <Panel
        title={t('Paycheck allocations')}
        action={editor.add({
          id: '',
          name: '',
          date: entryDate(data.month),
          amount: 0,
          essentials: 0,
          savings: 0,
          other: 0,
        })}
      >
        <Table
          columns={[
            'Date',
            'Paycheck',
            'Take-home pay',
            'Essentials',
            'Savings',
            'Other spending',
            'Unallocated',
            'Actions',
          ].map((label) => t(label))}
          rows={entries.map((item) => ({
            id: item.id,
            cells: [
              date(item.date),
              item.name,
              money(item.amount),
              money(item.essentials),
              money(item.savings),
              money(item.other),
              money(item.amount - allocated(item)),
              editor.actions(item),
            ],
          }))}
        />
      </Panel>
      <p className="sub section-help">{t('New paychecks are posted as income. Allocations are planning figures.')}</p>
      {editor.editor(fields, {
        validate: (entry) => (allocated(entry) > entry.amount ? t('Allocations exceed take-home pay.') : undefined),
      })}
    </>
  );
}
