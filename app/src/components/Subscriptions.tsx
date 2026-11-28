import type { RecurringCharge } from '../types';
import { usePlanner } from '../state/store';
import { dueDate, totalAmount } from '../utils/calculations';
import { useRecordEditor, type Field } from './RecordEditor';
import { Cards, Heading, Panel, Table, useUI } from './ui';

const fields: Field<RecurringCharge>[] = [
  { key: 'name', label: 'Subscription name' },
  { key: 'amount', label: 'Monthly fee ($)', kind: 'money' },
  { key: 'day', label: 'Day of the month', kind: 'number', min: 1, max: 31 },
];

export function Subscriptions() {
  const { data } = usePlanner();
  const { t, date, money, number } = useUI();
  const editor = useRecordEditor('subscriptions', 'Subscription');
  const amount = totalAmount(data.subscriptions);

  return (
    <>
      <Heading title={t('Subscriptions')} detail={t('Track recurring monthly charges and renewal dates')} />
      <Cards
        items={[
          { label: t('Monthly total'), value: money(amount), accent: true },
          { label: t('Annual equivalent'), value: money(amount * 12) },
          { label: t('Subscriptions'), value: number(data.subscriptions.length) },
        ]}
      />
      <Panel title={t('Recurring subscriptions')} action={editor.add({ id: '', name: '', amount: 0, day: 1 })}>
        <Table
          columns={['Subscription', 'Monthly fee', 'Renews', 'Actions'].map((label) => t(label))}
          rows={[...data.subscriptions]
            .sort((a, b) => a.day - b.day)
            .map((item) => ({
              id: item.id,
              cells: [item.name, money(item.amount), date(dueDate(item.day, data.month)), editor.actions(item)],
            }))}
        />
      </Panel>
      <p className="sub section-help">
        {t('Record subscription charges in Transactions to include them in monthly spending.')}
      </p>
      {editor.editor(fields)}
    </>
  );
}
