import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { translate } from '../i18n/translations';
import { usePlanner } from '../state/store';
import { formatter } from '../utils/format';

export function useUI() {
  const { data } = usePlanner();
  const { language, currency } = data.settings;
  return useMemo(
    () => ({
      ...formatter(language, currency),
      t: (message: string, values?: Record<string, string | number>) => translate(language, message, values),
    }),
    [language, currency],
  );
}

export function Heading({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="page-title">
      <h1>{title}</h1>
      {detail && <p className="sub">{detail}</p>}
    </div>
  );
}

export function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <div className="heading">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Cards({
  items,
}: {
  items: Array<{ label: string; value: ReactNode; detail?: string; accent?: boolean }>;
}) {
  return (
    <div className="cards">
      {items.map((item) => (
        <div className={'card' + (item.accent ? ' accent' : '')} key={item.label}>
          <span className="sub">{item.label}</span>
          <strong>{item.value}</strong>
          {item.detail && <div className="sub">{item.detail}</div>}
        </div>
      ))}
    </div>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className={'bar' + (value > 1 || value < 0 ? ' over' : '')} aria-hidden="true">
      <span style={{ width: Math.max(0, Math.min(100, value * 100)) + '%' }} />
    </div>
  );
}

export function Table({
  columns,
  rows,
  empty,
}: {
  columns: string[];
  rows: Array<{ id: string; cells: ReactNode[] }>;
  empty?: string;
}) {
  const { t } = useUI();
  if (!rows.length) return <p className="sub">{empty ?? t('No entries yet.')}</p>;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th scope="col" key={index}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {row.cells.map((cell, index) => (
                <td key={index}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id="modal-title">{title}</h2>
      {children}
    </dialog>
  );
}
