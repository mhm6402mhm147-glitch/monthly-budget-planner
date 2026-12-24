import { TargetPlan } from './TargetPlan';
import type { Page } from '../types';
import { usePlanner } from '../state/store';
import { categoryBudgets, categoryOf, monthly, sumBy, totalAmount, worth } from '../utils/calculations';
import { BillAlertList } from './BillsTracker';
import { Cards, Panel, useUI } from './ui';

const colors = ['#0F4C5C', '#D5A943', '#477E74', '#7679A0', '#A45446', '#8CA399'];
type Navigate = (page: Page, addTransaction?: boolean) => void;

function CashFlow({ values }: { values: [string, number, string][] }) {
  const { t, money } = useUI();
  const maximum = Math.max(...values.map(([, value]) => Math.abs(value)));
  if (!maximum) return <p className="sub">{t('Record a transaction to see your cash flow.')}</p>;
  return (
    <div className="cashflow">
      {values.map(([label, value, color]) => (
        <div key={label}>
          <div className="cash-label">
            <span>{t(label)}</span>
            <b className="money">{money(value)}</b>
          </div>
          <div className="cash-track" aria-hidden="true">
            <span style={{ background: color, width: (Math.abs(value) / maximum) * 100 + '%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function SpendingChart({ values, expenses }: { values: { name: string; actual: number }[]; expenses: number }) {
  const { t, money } = useUI();
  if (!expenses) return <p className="sub">{t('Record an expense to see the category breakdown.')}</p>;
  const sorted = values.filter((entry) => entry.actual > 0);
  const visible =
    sorted.length <= colors.length
      ? sorted
      : [
          ...sorted.slice(0, colors.length - 1),
          { name: 'Other categories', actual: sumBy(sorted.slice(colors.length - 1), (item) => item.actual) },
        ];
  let offset = 0;
  const segments = visible.map(({ actual }, index) => {
    const start = offset;
    offset += (actual / expenses) * 100;
    return colors[index] + ' ' + start + '% ' + (index === visible.length - 1 ? 100 : offset) + '%';
  });
  return (
    <div className="chart-layout">
      <div className="donut" style={{ background: 'conic-gradient(' + segments.join(',') + ')' }} aria-hidden="true">
        <div className="donut-center">
          <span className="sub">{t('Spent')}</span>
          <strong>{money(expenses)}</strong>
        </div>
      </div>
      <ul className="legend">
        {visible.map(({ name, actual }, index) => (
          <li key={index}>
            <span className="swatch" style={{ background: colors[index] }} />
            <span>{t(name)}</span>
            <strong>{money(actual)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Dashboard({ navigate }: { navigate: Navigate }) {
  const { data } = usePlanner();
  const { t, money, month, date, percent } = useUI();
  const { income, expenses, net, savingsRate, entries } = monthly(data);
  const link = (label: string, page: Page) => (
    <button className="btn small" onClick={() => navigate(page)}>
      {t(label)}
    </button>
  );
  return (
    <>
      <div className="hero">
        <div>
          <div className="kicker">{month(data.month)}</div>
          <h1>{t('Budget overview')}</h1>
          <p>{t('Track your cash flow, bills, and savings in one place.')}</p>
        </div>
        <button className="btn gold" onClick={() => navigate('transactions', true)}>
          + {t('Add: {item}', { item: t('Transaction') })}
        </button>
      </div>
      <Cards
        items={[
          { label: t('Income'), value: money(income) },
          { label: t('Expenses'), value: money(expenses) },
          { label: t(net < 0 ? 'Debt owed' : 'Net'), value: money(Math.abs(net)), detail: net < 0 ? t('Monthly cash-flow shortfall') : undefined },
          {
            label: t('Savings rate'),
            value: savingsRate === null ? '—' : percent(savingsRate, 2),
            detail: t('Net ÷ income'),
            accent: true,
          },
        ]}
      />
      <TargetPlan />
      <div className="dashboard-grid">
        <div className="split">
          <Panel title={t('Monthly cash flow')}>
            <CashFlow
              values={[
                ['Income', income, colors[0]],
                ['Expenses', expenses, colors[1]],
                [net < 0 ? 'Debt owed' : 'Net', Math.abs(net), net < 0 ? colors[4] : colors[2]],
              ]}
            />
          </Panel>
          <Panel title={t('Spending by category')} action={link('View budget', 'budgets')}>
            <SpendingChart values={categoryBudgets(data, entries)} expenses={expenses} />
          </Panel>
        </div>
        <div className="split">
          <Panel title={t('Upcoming bills')} action={link('View bills', 'bills')}>
            <BillAlertList limit={4} />
          </Panel>
          <Panel title={t('Recent transactions')} action={link('View all', 'transactions')}>
            {entries.length ? (
              entries.slice(0, 3).map((item) => (
                <div className="row" key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <div className="sub">
                      {date(item.date)} · {t(categoryOf(item))}
                    </div>
                  </div>
                  <b className={item.type === 'Income' ? 'money good' : 'money'}>
                    {item.type === 'Income' ? '+' : '−'}
                    {money(item.amount)}
                  </b>
                </div>
              ))
            ) : (
              <p className="sub">{t('No transactions recorded for this month.')}</p>
            )}
          </Panel>
        </div>
        <Cards
          items={[
            { label: t('Subscriptions'), value: money(totalAmount(data.subscriptions)), detail: t('Per month') },
            { label: t('Debt remaining'), value: money(totalAmount(data.debts)) },
            {
              label: t('Savings Goals'),
              value: money(totalAmount(data.goals)),
              detail: t('of {total}', { total: money(sumBy(data.goals, (goal) => goal.target)) }),
            },
            { label: t('Net Worth'), value: money(worth(data).netWorth), detail: t('Assets less liabilities') },
          ]}
        />
      </div>
    </>
  );
}
