import { usePlanner } from '../state/store';
import { analyze, type Totals } from '../utils/analytics';
import { Cards, Heading, Panel, Progress, useUI } from './ui';

export function Analytics() {
  const { data } = usePlanner();
  const { t, money, date, month } = useUI();
  const result = analyze(data.transactions, data.month);
  const largest = Math.max(0, ...result.categories.map(([, amount]) => Math.abs(amount)));
  const labels = ['Income', 'Expenses', 'Net'];

  const stats = (values: Totals) => (
    <>
      {labels.map((label, index) => {
        const value = values[index];
        const shown = label === 'Net' && value < 0 ? 'Debt owed' : label;
        return (
          <div className="row" key={label}>
            <div>
              <strong>{t(shown)}</strong>
            </div>
            <b className="money">{money(label === 'Net' ? Math.abs(value) : value)}</b>
          </div>
        );
      })}
    </>
  );

  return (
    <>
      <Heading title={t('Analytics')} />
      <Cards
        items={[
          {
            label: t('Daily burn rate'),
            value: result.burn !== null ? money(result.burn) : '—',
            accent: true,
          },
        ]}
      />
      <Panel title={t('Spending by category')}>
        {result.categories.length ? (
          result.categories.map(([name, amount]) => (
            <div className="analytics-bar" key={name}>
              <div className="row">
                <div>
                  <strong>{t(name)}</strong>
                </div>
                <b className="money">{money(amount)}</b>
              </div>
              <Progress value={largest ? Math.min(1, Math.abs(amount) / largest) : 0} />
            </div>
          ))
        ) : (
          <p className="sub">{t('Record an expense to see the category breakdown.')}</p>
        )}
      </Panel>
      <Panel title={t('Month-over-month')}>
        {result.monthOverMonth ? stats(result.monthOverMonth) : <p className="sub">{t('No prior-month data.')}</p>}
        {result.monthOverMonth && result.monthOverMonth[2] < 0 &&
          <p className="sub">{t("This shortfall is this month's cash-flow gap, not your total debt balance.")}</p>}
      </Panel>
      <Panel title={t('Unusual expenses')}>
        {result.anomalies.length ? (
          result.anomalies.map((row) => (
            <div className="row" key={row.id}>
              <div>
                <strong>{row.name}</strong>
                <div className="sub">
                  {date(row.date)} · {t(row.category || 'Uncategorized')}
                  {row.paymentMethod ? ` · ${t(row.paymentMethod)}` : ''} · {data.settings.currency}
                </div>
              </div>
              <b className="money">−{money(row.amount)}</b>
            </div>
          ))
        ) : (
          <p className="sub">{t('No unusual expenses flagged.')}</p>
        )}
      </Panel>
      <Panel title={t('Next-month forecast')}>
        <p className="sub">{month(result.forecastMonth)}</p>
        {result.forecast ? stats(result.forecast) : <p className="sub">{t('No entries yet.')}</p>}
      </Panel>
    </>
  );
}
