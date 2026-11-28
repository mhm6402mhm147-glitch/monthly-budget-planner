import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { Transaction } from '../types';

export function saveFile(name: string, content: string, type: string) {
  const data = new Blob([content], { type });
  const url = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export async function shareFile(name: string, content: string, type: string) {
  if (Capacitor.isNativePlatform()) {
    const path = 'exports/' + Date.now() + '/' + name;
    const saved = await Filesystem.writeFile({
      path, data: content, directory: Directory.Cache, encoding: Encoding.UTF8, recursive: true,
    });
    await Share.share({ title: name, files: [saved.uri] });
    return;
  }
  const file = new File([content], name, { type });
  const target = window as Window & { showSaveFilePicker?: (options: { suggestedName: string }) =>
    Promise<{ createWritable(): Promise<{ write(file: File): Promise<void>; close(): Promise<void> }> }> };
  if (target.showSaveFilePicker) {
    try {
      const handle = await target.showSaveFilePicker({ suggestedName: name });
      const stream = await handle.createWritable();
      await stream.write(file);
      await stream.close();
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (!(error instanceof DOMException && (error.name === 'SecurityError' || error.name === 'NotAllowedError'))) throw error;
    }
  }
  const files = [file];
  if (!navigator.canShare?.({ files })) return saveFile(name, content, type);
  await navigator.share({ files });
}

const header = ['date', 'type', 'category', 'name', 'amount', 'currency'];
const quote = (value: string) => '"' + value.replaceAll('"', '""') + '"';
export function toCsv(rows: Transaction[], currency: string) {
  return [[...header, 'payment_method'].join(','), ...rows.map(row => [
    row.date, row.type, row.category, row.name, (row.amount / 100).toFixed(2), currency, row.paymentMethod ?? '',
  ].map(quote).join(','))].join('\r\n');
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted && char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
    else if (char === '"' && (quoted || !cell)) quoted = !quoted;
    else if (!quoted && char === ',') { row.push(cell); cell = ''; }
    else if (!quoted && char === '\n') { rows.push([...row, cell.replace(/\r$/, '')]); row = []; cell = ''; }
    else cell += char;
  }
  if (quoted) throw new Error('CSV contains an unclosed quote.');
  if (row.length || cell) rows.push([...row, cell.replace(/\r$/, '')]);
  return rows;
}

export function fromCsv(text: string, currency: string): Transaction[] {
  const [columns, ...rows] = parseCsv(text);
  const includesPayment = columns?.length === 7 && columns[6] === 'payment_method';
  if (!columns || (!includesPayment && columns.length !== header.length) || header.some((label, i) => label !== columns[i])) {
    throw new Error('CSV columns must match a planner CSV export.');
  }
  return rows.filter(row => row.some(Boolean)).map(([date, type, category, name, amount, code, ...extra], i) => {
    const cents = Math.round(Number(amount) * 100);
    const day = new Date(date);
    if (extra.length !== (includesPayment ? 1 : 0) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+day) ||
        day.toISOString().slice(0, 10) !== date || !name.trim() || (type !== 'Income' && type !== 'Expense') ||
        !/^\d+(\.\d{1,2})?$/.test(amount) || !Number.isSafeInteger(cents) || cents <= 0 || code !== currency) {
      throw new Error('Invalid transaction or different currency on CSV row ' + (i + 2) + '.');
    }
    return { id: '', date, type, category, name, amount: cents, paymentMethod: extra[0] };
  });
}
