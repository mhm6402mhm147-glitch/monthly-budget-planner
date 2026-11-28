import type { Account } from '../types';
import { usePlanner } from '../state/store';
import { worth } from '../utils/calculations';
import { useRecordEditor, type Field } from './RecordEditor';
import { Cards, Heading, Panel, Table, useUI } from './ui';

const fields: Field<Account>[] = [
  { key: 'name', label: 'Account name' },
  { key: 'type', label: 'Type', kind: 'select', choices: ['Asset', 'Liability'] },
  { key: 'amount', label: 'Value ($)', kind: 'money' },
];

export function NetWorth() {
  const { data } = usePlanner();
  const { t, money } = useUI();
  const { assets, liabilities, netWorth } = worth(data);
  const editor = useRecordEditor('assets', 'Account');
  return (
    <>
      <Heading title={t('Net Worth')} detail={t('Track asset values and liabilities')} />
      <Cards
        items={[
          { label: t('Net Worth'), value: money(netWorth), accent: true },
          { label: t('Assets'), value: money(assets) },
          { label: t('Liabilities'), value: money(liabilities), detail: t('Includes Debt Payoff balances') },
        ]}
      />
      <Panel
        title={t('Assets and other liabilities')}
        action={editor.add({ id: '', name: '', type: 'Asset', amount: 0 })}
      >
        <Table
          columns={['Account', 'Type', 'Value', 'Actions'].map((label) => t(label))}
          rows={data.assets.map((item) => ({
            id: item.id,
            cells: [item.name, t(item.type), money(item.amount), editor.actions(item)],
          }))}
        />
      </Panel>
      <p className="sub section-help">{t('Add liabilities here if you track them outside Debt Payoff.')}</p>
      {editor.editor(fields)}
    </>
  );
}
