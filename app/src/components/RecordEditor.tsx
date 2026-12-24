import { useId, useState, type FormEvent, type ReactNode } from 'react';
import type { Collection, RecordOf } from '../types';
import { planner } from '../state/store';
import { Modal, useUI } from './ui';

const ADD_CATEGORY = 'add-category';

export interface Field<T> {
  key: Extract<keyof T, string>;
  label: string;
  kind?: 'text' | 'date' | 'month' | 'money' | 'number' | 'select';
  choices?: readonly string[];
  addChoice?: (name: string) => string;
  required?: boolean;
  min?: number;
  max?: number;
}

export function useRecordEditor<K extends Collection>(collection: K, label: string, initial?: RecordOf<K>) {
  type Item = RecordOf<K>;
  const [draft, setDraft] = useState<Item | null>(initial ?? null);
  const { t } = useUI();

  return {
    create: setDraft,
    add(defaults: Item) {
      return (
        <button className="btn primary" onClick={() => setDraft(defaults)}>
          + {t('Add: {item}', { item: t(label) })}
        </button>
      );
    },
    actions(record: Item, extra?: ReactNode) {
      return (
        <div className="actions">
          {extra}
          <button className="btn small" onClick={() => setDraft(record)}>
            {t('Edit')}
          </button>
          <button
            className="btn small danger"
            onClick={() => {
              if (window.confirm(t('Delete this entry?'))) planner.remove(collection, record.id);
            }}
          >
            {t('Delete')}
          </button>
        </div>
      );
    },
    editor(
      fields: readonly Field<Item>[] | ((values: Record<string, string>) => readonly Field<Item>[]),
      options?: {
        validate?: (record: Item) => string | undefined;
        prepare?: (record: Item) => Item;
      },
    ) {
      return (
        draft && (
          <RecordEditor
            title={t(draft.id ? 'Edit: {item}' : 'Add: {item}', { item: t(label) })}
            record={draft}
            fields={fields}
            validate={options?.validate}
            onClose={() => setDraft(null)}
            onSave={(record) => {
              planner.save(collection, options?.prepare ? options.prepare(record) : record);
              setDraft(null);
            }}
          />
        )
      );
    },
  };
}

export function RecordEditor<T extends object>({
  title,
  record,
  fields,
  validate,
  onClose,
  onSave,
}: {
  title: string;
  record: T;
  fields: readonly Field<T>[] | ((values: Record<string, string>) => readonly Field<T>[]);
  validate?: (record: T) => string | undefined;
  onClose: () => void;
  onSave: (record: T) => void;
}) {
  const display = useUI();
  const { t } = display;
  // Keep the profile currency shown when this editor opens.
  const [moneyFormat] = useState(() => display);
  const { currency, moneyInput, fromDisplay, moneyStep } = moneyFormat;
  const initialMoney = (field: Field<T>) => moneyInput(Number(record[field.key]));
  const limit = (value: number) => Number(moneyInput(Math.round(value * 100)));
  const prefix = useId();
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      (typeof fields === 'function' ? fields({}) : fields).map((field) => [
        field.key,
        field.kind === 'money' ? initialMoney(field) : String(record[field.key] ?? ''),
      ]),
    ),
  );
  const [error, setError] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const activeFields = typeof fields === 'function' ? fields(values) : fields;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addingCategory) return;
    const update = { ...record };
    for (const field of activeFields) {
      const value = (values[field.key] ?? '').trim();
      if (!value && field.required !== false) {
        setError(t('Complete the required fields.'));
        return;
      }
      let converted: number | string = value;
      if (field.kind === 'money') {
        const minimum = Math.round((field.min ?? 0) * 100);
        const maximum = Math.round((field.max ?? 99_999_999) * 100);
        const original = Number(record[field.key]);
        const numeric = Number(value);
        if (numeric === Number(initialMoney(field)) && original >= minimum && original <= maximum) converted = original;
        else if (field.max !== undefined && numeric === limit(field.max)) converted = maximum;
        else converted = fromDisplay(numeric);
        if (!Number.isSafeInteger(converted) || converted < minimum || converted > maximum) {
          setError(t('Enter a valid amount in {currency}.', { currency }));
          return;
        }
      } else if (field.kind === 'number') converted = Number(value);
      Object.assign(update, { [field.key]: converted });
    }
    const issue = validate?.(update);
    if (issue) setError(issue);
    else onSave(update);
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="editor-form">
        {activeFields.map((field) => {
          const { key, kind, label, choices, addChoice, min, max, required = true } = field;
          const id = prefix + key;
          const value = values[key] ?? '';
          const numeric = kind === 'money' || kind === 'number';
          const change = (next: string) => {
            setError('');
            setValues((current) => ({ ...current, [key]: next }));
          };
          return (
            <div className="field" key={key}>
              <label htmlFor={id}>
                {kind === 'money' && currency !== 'USD'
                  ? t(label).replace(/\((?:\$|美元)\)|（(?:\$|美元)）/u, '(' + currency + ')')
                  : t(label)}
              </label>
              {kind === 'select' ? (
                <>
                  <select id={id} value={addChoice ? addingCategory ? ADD_CATEGORY : value ? 'name:' + value : '' : value}
                    required={required} onChange={event => {
                      const next = event.target.value;
                      if (addChoice) {
                        setAddingCategory(next === ADD_CATEGORY);
                        setCategoryName('');
                        if (next === ADD_CATEGORY) return;
                      }
                      change(addChoice && next ? next.slice(5) : next);
                    }}>
                    {addChoice && <option value="">{t('Uncategorized')}</option>}
                    {choices?.map(option => (
                      <option value={addChoice ? 'name:' + option : option} key={option}>{t(option)}</option>
                    ))}
                    {addChoice && <option value={ADD_CATEGORY}>{t('Add new category')}</option>}
                  </select>
                  {addChoice && addingCategory && <div className="category-create">
                    <label>{t('New category name')}<input autoFocus maxLength={100} value={categoryName}
                      onChange={event => setCategoryName(event.target.value)}
                      onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} /></label>
                    <div className="actions">
                      <button type="button" className="btn" onClick={() => { setAddingCategory(false); setCategoryName(''); }}>
                        {t('Cancel')}
                      </button>
                      <button type="button" className="btn primary" disabled={!categoryName.trim()} onClick={() => {
                        change(addChoice(categoryName.trim()));
                        setAddingCategory(false);
                        setCategoryName('');
                      }}>{t('Save category')}</button>
                    </div>
                  </div>}
                </>
              ) : (
                <input
                  id={id}
                  value={value}
                  onChange={(event) => change(event.target.value)}
                  required={required}
                  type={numeric ? 'number' : kind || 'text'}
                  min={
                    kind === 'money'
                      ? limit(min ?? 0)
                      : numeric
                        ? (min ?? 0)
                        : kind === 'date'
                          ? '1000-01-01'
                          : undefined
                  }
                  max={
                    kind === 'money'
                      ? limit(max ?? 99_999_999)
                      : numeric
                        ? (max ?? 99_999_999)
                        : kind === 'date'
                          ? '9999-12-31'
                          : undefined
                  }
                  step={kind === 'money' ? moneyStep : numeric ? '1' : undefined}
                  maxLength={100}
                />
              )}
            </div>
          );
        })}
        {error && (
          <p className="bad" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button className="btn primary" type="submit" disabled={addingCategory}>
            {t('Save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
