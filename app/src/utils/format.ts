import type { Currency } from './currency';
import type { Language } from '../i18n/translations';

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
}

export function entryDate(month: string) {
  const today = localDate();
  return today.startsWith(month) ? today : month + '-01';
}

export function formatter(language: Language, currency: Currency = 'USD') {
  const full = new Intl.NumberFormat(language, { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const whole = new Intl.NumberFormat(language, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  const digits = full.resolvedOptions().maximumFractionDigits ?? 2;
  const toDisplay = (minor: number) => minor / 100;
  const money = (minor: number) => minor % 100 === 0 ? whole.format(toDisplay(minor)) : full.format(toDisplay(minor));
  const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const date = new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', calendar: 'gregory' });
  const month = new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', calendar: 'gregory' });
  const number = new Intl.NumberFormat(language);
  return {
    money,
    time: (value: number) => time.format(new Date(value)),
    currency,
    toDisplay,
    fromDisplay: (value: number) => Math.round(value * 100),
    moneyInput: (value: number) => toDisplay(value).toFixed(digits),
    moneyStep: 10 ** -digits,
    date: (value: string) => date.format(new Date(value + 'T12:00:00')),
    month: (value: string) => month.format(new Date(value + '-01T12:00:00')),
    number: (value: number) => number.format(value),
    percent: (value: number, digits = 1) =>
      new Intl.NumberFormat(language, {
        style: 'percent',
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(value),
  };
}
