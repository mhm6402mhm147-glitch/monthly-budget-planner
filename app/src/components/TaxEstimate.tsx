import { useState } from 'react';
import { useUI } from './ui';

export function TaxEstimate({ rates, requiresSelection = false }: { rates: { label: string; rate: number }[]; requiresSelection?: boolean }) {
  const { t, money } = useUI();
  const [amount, setAmount] = useState('');
  const [label, setLabel] = useState('');
  const choice = rates.find(item => item.label === label) ?? (requiresSelection ? undefined : rates[0]);
  if (!rates.length) return null;
  const base = Math.round(Number(amount) * 100);
  const valid = amount !== '' && Number.isSafeInteger(base) && base >= 0 && base <= 100_000_000_000;
  const tax = choice ? Math.round(base * choice.rate / 100) : 0;
  return <div className="profile-form">
    <label>{t('Taxable amount')}<input type="number" min="0" step="0.01" value={amount} onChange={event => setAmount(event.target.value)}/></label>
    <label>{t(requiresSelection ? 'State or territory' : 'Applicable rate')}<select value={choice?.label ?? ''} onChange={event => setLabel(event.target.value)}>
      {requiresSelection && <option value="" disabled>{t('Select the supply state or district')}</option>}
      {rates.map(item => <option key={item.label} value={item.label}>{item.label} · {item.rate}%</option>)}
    </select></label>
    {valid && choice && <p role="status">{t('Estimated tax')}: <strong>{money(tax)}</strong> · {t('Total including tax')}: <strong>{money(base + tax)}</strong></p>}
  </div>;
}
