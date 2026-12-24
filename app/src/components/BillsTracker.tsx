import type { RecurringCharge } from '../types';
import { planner, usePlanner } from '../state/store';
import { billAlerts, billPaid, daysBetween, dueDate, totalAmount } from '../utils/calculations';
import { localDate } from '../utils/format';
import { useRecordEditor, type Field } from './RecordEditor';
import { Cards, Heading, Panel, Table, useUI } from './ui';

export function BillBadge({ days }: { days: number }) {
  const { t, number } = useUI();
  return (
    <span className={'badge ' + (days < 0 ? 'late' : 'warn')}>
      {days < 0
        ? t('{days}d overdue', { days: number(-days) })
        : days === 0
          ? t('Due today')
          : t('Due in {days}d', { days: number(days) })}
    </span>
  );
}

export function BillAlertList({ limit }: { limit?: number }) {
  const { data } = usePlanner();
  const { t, date, money, number } = useUI();
  const alerts = billAlerts(data);
  const visible = alerts.slice(0, limit ?? alerts.length);
  if (!alerts.length)
    return (
      <p className="sub">
        {t('No overdue bills or bills due in the next {days} days.', { days: number(data.settings.billLeadDays) })}
      </p>
    );
  return (
    <>
      {visible.map(({ bill, due, days }) => (
        <div className="row" key={bill.id + due}>
          <div>
            <strong>{bill.name}</strong>
            <div className="sub">{date(due)}</div>
          </div>
          <div className="bill-values">
            <BillBadge days={days} />
            <b className="money">{money(bill.amount)}</b>
          </div>
        </div>
      ))}
      {alerts.length > visible.length && (
        <p className="sub">{t('+{count} more in Bills Tracker', { count: number(alerts.length - visible.length) })}</p>
      )}
    </>
  );
}

const fields: Field<RecurringCharge>[] = [
  { key: 'name', label: 'Bill name' },
  { key: 'amount', label: 'Amount ($)', kind: 'money' },
  { key: 'day', label: 'Day of the month', kind: 'number', min: 1, max: 31 },
];

export function BillsTracker() {
  const { data } = usePlanner();
  const { t, date, money, month, number } = useUI();
  const editor = useRecordEditor('bills', 'Bill');
  const total = totalAmount(data.bills);
  const paid = totalAmount(data.bills.filter((bill) => billPaid(data, bill.id)));
  const today = localDate();

  return (
    <>
      <Heading
        title={t('Bills Tracker')}
        detail={month(data.month) + ' · ' + t('Track recurring bills and mark each month paid')}
      />
      <Cards
        items={[
          { label: t('Scheduled'), value: money(total) },
          { label: t('Paid'), value: money(paid) },
          { label: t('Unpaid'), value: money(total - paid), accent: true },
          {
            label: t('Bill alerts'),
            value: number(billAlerts(data, today).length),
            detail: t('Current and upcoming month'),
          },
        ]}
      />
      <div className="stack">
        <Panel title={t('Recurring bills')} action={editor.add({ id: '', name: '', amount: 0, day: 1 })}>
          <Table
            columns={['Bill', 'Due', 'Amount', 'Status', 'Actions'].map((label) => t(label))}
            rows={[...data.bills]
              .sort((a, b) => a.day - b.day)
              .map((bill) => {
                const paid = billPaid(data, bill.id);
                const due = dueDate(bill.day, data.month);
                const days = daysBetween(today, due);
                const status = paid ? (
                  <span className="badge">{t('Paid')}</span>
                ) : data.month < today.slice(0, 7) ? (
                  t('Unpaid')
                ) : days <= data.settings.billLeadDays ? (
                  <BillBadge days={days} />
                ) : (
                  t('Scheduled')
                );
                return {
                  id: bill.id,
                  cells: [
                    bill.name,
                    date(due),
                    money(bill.amount),
                    status,
                    editor.actions(
                      bill,
                      <button className="btn small" onClick={() => planner.toggleBill(bill.id, data.month)}>
                        {t(paid ? 'Mark unpaid' : 'Mark paid')}
                      </button>,
                    ),
                  ],
                };
              })}
          />
        </Panel>
        <Panel title={t('Bill alerts')}>
          <BillAlertList />
        </Panel>
        <p className="sub">{t('New bills are posted automatically. Marking a new bill paid in its posted month does not add a duplicate.')}</p>
      </div>
      {editor.editor(fields)}
    </>
  );
}
