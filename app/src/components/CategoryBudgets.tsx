import { usePlanner } from '../state/store';
import type { CategoryBudget } from '../types';
import { categoryBudgets, monthly, progress, sumBy } from '../utils/calculations';
import { useRecordEditor, type Field } from './RecordEditor';
import { Cards, Heading, Panel, Progress, Table, useUI } from './ui';

const fields: Field<CategoryBudget>[] = [
  { key: 'name', label: 'Category' },
  { key: 'amount', label: 'Monthly limit ($)', kind: 'money' },
];

export function CategoryBudgets() {
  const { data } = usePlanner();
  const { t, money, month } = useUI();
  const editor = useRecordEditor('budgets', 'Category');
  const categories = categoryBudgets(data);
  const planned = sumBy(categories, (row) => row.budget?.amount ?? 0);
  const spent = monthly(data).expenses;
  const defaults = { id: '', name: '', amount: 0, month: data.month };

  return (
    <>
      <Heading
        title={t('Remaining Budget')}
        detail={month(data.month) + ' · ' + t('Category limits and actual spending')}
      />
      <Cards
        items={[
          { label: t('Planned'), value: money(planned) },
          { label: t('Spent'), value: money(spent) },
          { label: t('Remaining Budget'), value: money(planned - spent), accent: true },
        ]}
      />
      <Panel title={t('Budget categories')} action={editor.add(defaults)}>
        <Table
          columns={['Category', 'Planned', 'Spent', 'Remaining', 'Actions'].map((label) => t(label))}
          rows={categories.map(({ budget, name, actual }) => ({
            id: name,
            cells: [
              <>
                <b>{t(name)}</b>
                <Progress value={budget?.amount ? progress(actual, budget.amount) : actual > 0 ? 1.01 : 0} />
              </>,
              budget ? money(budget.amount) : '—',
              money(actual),
              budget ? <b className={budget.amount < actual ? 'bad' : 'good'}>{money(budget.amount - actual)}</b> : '—',
              budget ? (
                editor.actions(budget)
              ) : (
                <button className="btn small" onClick={() => editor.create({ ...defaults, name })}>
                  {t('Set limit')}
                </button>
              ),
            ],
          }))}
        />
      </Panel>
      {editor.editor(fields, {
        validate: (entry) =>
          data.budgets.some(
            (item) =>
              item.month === entry.month &&
              item.id !== entry.id &&
              item.name.toLowerCase() === entry.name.toLowerCase(),
          )
            ? t('A category with this name already exists for this month.')
            : undefined,
      })}
    </>
  );
}
