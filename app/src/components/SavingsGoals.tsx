import { useState } from 'react';
import type { TargetBalance } from '../types';
import { planner, usePlanner } from '../state/store';
import { monthlyTarget, challengeWeeks, progress, sumBy, totalAmount, weekAmount } from '../utils/calculations';
import { RecordEditor, useRecordEditor, type Field } from './RecordEditor';
import { Cards, Heading, Panel, Progress, Table, useUI } from './ui';

const fields: Field<TargetBalance>[] = [
  { key: 'name', label: 'Goal name' },
  { key: 'amount', label: 'Already saved ($)', kind: 'money' },
  { key: 'deadline', label: 'Target month', kind: 'month', required: false },
  { key: 'target', label: 'Savings target ($)', kind: 'money', min: 0.01 },
];

export function SavingsGoals() {
  const { data } = usePlanner();
  const { t, money, number, percent } = useUI();
  const editor = useRecordEditor('goals', 'Goal');
  const [contribution, setContribution] = useState<TargetBalance | null>(null);
  const saved = totalAmount(data.goals);
  const target = sumBy(data.goals, (item) => item.target);
  const fraction = progress(saved, target);
  const weekly = (week: number) => weekAmount(week, data);
  const challengeTarget = sumBy(challengeWeeks, weekly);
  const challengeSaved = sumBy(data.weeks, weekly);
  return (
    <>
      <Heading title={t('Savings Goals')} detail={t('Set savings targets and track contributions')} />
      <Cards
        items={[
          { label: t('Saved'), value: money(saved), detail: t('of {total}', { total: money(target) }), accent: true },
          {
            label: t('Still needed'),
            value: money(sumBy(data.goals, (item) => Math.max(0, item.target - item.amount))),
          },
          { label: t('Overall progress'), value: percent(fraction) },
        ]}
      />
      <div className="stack">
        <Panel title={t('Your goals')} action={editor.add({ id: '', name: '', amount: 0, target: 0 })}>
          <div className="progress-summary">
            <div className="cash-label">
              <b>{t('Total saved')}</b>
              <span>{percent(fraction)}</span>
            </div>
            <Progress value={fraction} />
          </div>
          <Table
            columns={['Goal', 'Saved', 'Target', 'Save this month', 'Progress', 'Actions'].map((label) => t(label))}
            rows={data.goals.map((item) => ({
              id: item.id,
              cells: [
                item.name,
                money(item.amount),
                money(item.target),
                item.deadline ? money(monthlyTarget(item.target - item.amount, item.deadline, data.month)) : '—',
                <>
                  {percent(progress(item.amount, item.target))}
                  <Progress value={progress(item.amount, item.target)} />
                </>,
                editor.actions(
                  item,
                  <button className="btn small" onClick={() => setContribution(item)}>
                    {t('Add savings')}
                  </button>,
                ),
              ],
            }))}
          />
        </Panel>
        <p className="sub">
          {t('Update your account balances in Net Worth when you want them to reflect new savings.')}
        </p>
        <Panel title={t('52-Week Savings Challenge')}>
          <p className="sub section-note">
            {t('Save {first} in week 1, {second} in week 2, and increase by {first} each week', {
              first: money(weekly(1)),
              second: money(weekly(2)),
            })}
          </p>
          <Cards
            items={[
              {
                label: t('Saved'),
                value: money(challengeSaved),
                detail: t('of {total}', { total: money(challengeTarget) }),
                accent: true,
              },
              { label: t('Remaining'), value: money(challengeTarget - challengeSaved) },
              { label: t('Weeks completed'), value: number(data.weeks.length) + ' / ' + number(challengeWeeks.length) },
            ]}
          />
          <Progress value={progress(challengeSaved, challengeTarget)} />
          <div className="weeks">
            {challengeWeeks.map((week) => (
              <label className="week" key={week}>
                <input type="checkbox" checked={data.weeks.includes(week)} onChange={() => planner.toggleWeek(week)} />
                <span>
                  {t('Week {week}', { week: number(week) })}
                  <br />
                  <strong>{money(weekly(week))}</strong>
                </span>
              </label>
            ))}
          </div>
        </Panel>
      </div>
      {editor.editor(fields)}
      {contribution && (
        <RecordEditor
          title={t('Add savings')}
          record={{ amount: 0 }}
          fields={[{ key: 'amount', label: 'Contribution ($)', kind: 'money', min: 0.01 }]}
          onClose={() => setContribution(null)}
          onSave={({ amount }) => {
            const live = data.goals.find((entry) => entry.id === contribution.id);
            if (live) planner.adjustTarget('goals', live.id, amount);
            setContribution(null);
          }}
        />
      )}
    </>
  );
}
