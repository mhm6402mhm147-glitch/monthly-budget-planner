import type { Grocery, Meal } from '../types';
import { planner, usePlanner } from '../state/store';
import { inMonth, sumBy } from '../utils/calculations';
import { entryDate } from '../utils/format';
import { useRecordEditor, type Field } from './RecordEditor';
import { Cards, Heading, Panel, Table, useUI } from './ui';

const mealFields: Field<Meal>[] = [
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'slot', label: 'Meal', kind: 'select', choices: ['Breakfast', 'Lunch', 'Dinner', 'Snack'] },
  { key: 'name', label: 'What are you having?' },
];
const groceryFields: Field<Grocery>[] = [
  { key: 'name', label: 'Item' },
  { key: 'qty', label: 'Quantity', kind: 'number', min: 1, max: 100000 },
  { key: 'amount', label: 'Estimated unit cost ($)', kind: 'money' },
];

export function MealGrocery() {
  const { data } = usePlanner();
  const { t, money, month, date, number } = useUI();
  const meals = inMonth(data.meals, data.month).sort((a, b) => a.date.localeCompare(b.date));
  const groceries = data.groceries.filter((item) => item.month === data.month);
  const cost = (item: Grocery) => item.amount * item.qty;
  const mealEditor = useRecordEditor('meals', 'Meal');
  const groceryEditor = useRecordEditor('groceries', 'Grocery item');
  return (
    <>
      <Heading
        title={t('Meal & Grocery Planner')}
        detail={month(data.month) + ' · ' + t('Plan meals and check off your shopping list')}
      />
      <Cards
        items={[
          { label: t('Meals planned'), value: number(meals.length) },
          { label: t('Estimated grocery cost'), value: money(sumBy(groceries, cost)), accent: true },
          {
            label: t('Left to buy'),
            value: money(
              sumBy(
                groceries.filter((item) => !item.bought),
                cost,
              ),
            ),
          },
        ]}
      />
      <div className="stack">
        <Panel
          title={t('Meal schedule')}
          action={mealEditor.add({ id: '', name: '', slot: 'Dinner', date: entryDate(data.month) })}
        >
          <Table
            columns={['Date', 'Meal', 'Plan', 'Actions'].map((label) => t(label))}
            rows={meals.map((item) => ({
              id: item.id,
              cells: [date(item.date), t(item.slot), item.name, mealEditor.actions(item)],
            }))}
          />
        </Panel>
        <Panel
          title={t('Grocery list')}
          action={groceryEditor.add({ id: '', name: '', qty: 1, amount: 0, bought: false, month: data.month })}
        >
          <Table
            columns={['Item', 'Quantity', 'Unit cost', 'Estimate', 'Actions'].map((label) => t(label))}
            rows={groceries.map((item) => ({
              id: item.id,
              cells: [
                <label className="check">
                  <input
                    type="checkbox"
                    checked={item.bought}
                    onChange={() => planner.save('groceries', { ...item, bought: !item.bought })}
                  />
                  {item.name}
                </label>,
                number(item.qty),
                money(item.amount),
                money(cost(item)),
                groceryEditor.actions(item),
              ],
            }))}
          />
        </Panel>
      </div>
      {mealEditor.editor(mealFields)}
      {groceryEditor.editor(groceryFields)}
    </>
  );
}
