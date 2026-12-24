import { usePlanner } from '../state/store';
import { plannedTargets } from '../utils/calculations';
import { Cards, Panel, useUI } from './ui';

export function TargetPlan() {
  const { data } = usePlanner();
  const { t, money } = useUI();
  if (![...data.goals, ...data.debts].some(row => row.deadline)) return null;
  const { savings, debt, available } = plannedTargets(data);
  return <Panel title={t('Monthly target plan')}>
    <Cards items={[
      { label: t('Save this month'), value: money(savings) },
      { label: t('Pay this month'), value: money(debt) },
      { label: t(available < 0 ? 'Plan shortfall' : 'Net after targets'), value: money(Math.abs(available)) },
    ]} />
  </Panel>;
}
