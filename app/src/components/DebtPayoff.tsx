import { useState } from 'react';
import type { TargetBalance } from '../types';
import { planner, usePlanner } from '../state/store';
import { monthly, monthlyTarget, progress, sumBy, totalAmount } from '../utils/calculations';
import { RecordEditor, useRecordEditor, type Field } from './RecordEditor';
import { Cards, Heading, Panel, Progress, Table, useUI } from './ui';

const fields: Field<TargetBalance>[] = [
  { key: 'name', label: 'Debt name' },
  { key: 'amount', label: 'Remaining balance ($)', kind: 'money' },
  { key: 'deadline', label: 'Target month', kind: 'month', required: false },
  { key: 'target', label: 'Starting balance ($)', kind: 'money', min: 0.01 },
];

export function DebtPayoff() {
  const { data } = usePlanner();
  const { t, money, percent } = useUI();
  const editor = useRecordEditor('debts', 'Debt');
  const [payment, setPayment] = useState<TargetBalance | null>(null);
  const cashShortfall = Math.max(0, -monthly(data).net);
  const starting = sumBy(data.debts, (debt) => debt.target);
  const remaining = totalAmount(data.debts);
  const paid = starting - remaining;
  return (
    <>
      <Heading title={t('Debt Payoff')} detail={t('Track balances and apply payments to each debt')} />
      <Cards
        items={[
          { label: t('Remaining'), value: money(remaining), accent: true },
          { label: t('Paid down'), value: money(paid) },
          { label: t('Starting balances'), value: money(starting) },
        ]}
      />
      {!!cashShortfall && <Panel title={t('Monthly cash-flow shortfall')}>
        <p>{t('Debt owed')}: <strong>{money(cashShortfall)}</strong></p>
        <p className="sub">{t("This shortfall is this month's cash-flow gap, not your total debt balance.")}</p>
      </Panel>}
      <Panel title={t('Debt accounts')} action={editor.add({ id: '', name: '', amount: 0, target: 0 })}>
        <div className="progress-summary">
          <div className="cash-label">
            <b>{t('Total paid down')}</b>
            <span>{percent(progress(paid, starting))}</span>
          </div>
          <Progress value={progress(paid, starting)} />
        </div>
        <Table
          columns={['Account', 'Remaining', 'Starting balance', 'Pay this month', 'Progress', 'Actions'].map((label) => t(label))}
          rows={data.debts.map((debt) => {
            const fraction = progress(debt.target - debt.amount, debt.target);
            return {
              id: debt.id,
              cells: [
                debt.name,
                money(debt.amount),
                money(debt.target),
                debt.deadline ? money(monthlyTarget(debt.amount, debt.deadline, data.month)) : '—',
                <>
                  {percent(fraction)}
                  <Progress value={fraction} />
                </>,
                editor.actions(
                  debt,
                  debt.amount > 0 && (
                    <button className="btn small" onClick={() => setPayment(debt)}>
                      {t('Pay down')}
                    </button>
                  ),
                ),
              ],
            };
          })}
        />
      </Panel>
      <p className="sub section-help">
        {t(
          'Debt balances flow into Net Worth. Payments are posted automatically.',
        )}
      </p>
      {editor.editor(fields)}
      {payment && (
        <RecordEditor
          title={t('Pay down')}
          record={{ amount: 0 }}
          fields={[{ key: 'amount', label: 'Payment ($)', kind: 'money', min: 0.01, max: payment.amount / 100 }]}
          onClose={() => setPayment(null)}
          onSave={({ amount }) => {
            const live = data.debts.find((entry) => entry.id === payment.id);
            if (live && amount <= live.amount) planner.adjustTarget('debts', live.id, amount);
            setPayment(null);
          }}
        />
      )}
    </>
  );
}
