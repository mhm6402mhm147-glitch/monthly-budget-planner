import { usePlanner } from '../state/store';
import { plannedTargets } from '../utils/calculations';
import { Cards, Panel, useUI } from './ui';

export function TargetPlan() {
  const { data } = usePlanner();
  const { t, money } = useUI();
  if (![...data.goals, ...data.debts].some(row => row.deadline)) return null;
  const { savings, debt, net, available } = plannedTargets(data);
  return <Panel title={t('Monthly target plan')}>
    <Cards items={[
      { label: t(net < 0 ? 'Debt owed' : 'Cash net before targets'), value: money(Math.abs(net)),
        detail: net < 0 ? t('Monthly cash-flow shortfall') : undefined },
      { label: t('Save this month'), value: money(savings) },
      { label: t('Pay this month'), value: money(debt) },
      { label: t(available < 0 ? 'Plan shortfall' : 'Net after targets'), value: money(Math.abs(available)) },
    ]} />
    <p className="sub">{t('Net after targets = cash net − save this month − pay this month.')}</p>
    {net < 0 && <p className="sub">{t("This shortfall is this month's cash-flow gap, not your total debt balance.")}</p>}
  </Panel>;
}
