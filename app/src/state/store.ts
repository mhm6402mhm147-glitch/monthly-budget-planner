import { convertData, presetDetails, sectionDetails, updateLink } from './linkedLedger';
import { useSyncExternalStore } from 'react';
import { isCurrency, type Currency } from '../utils/currency';
import { demoData } from '../data/demoData';
import { isLanguage, type Language } from '../i18n/translations';
import type { Collection, PlannerState, RecordOf } from '../types';
import { billKey, categoryOf, challengeWeeks, dueDate, weekAmount } from '../utils/calculations';

import { defaultColors, uid, profileTypes, hex, type Profile, type Workspace, type NewProfile } from './profileData';

const legacyKey = 'monthly-budget-planner-v1';
const storageKey = 'budget-planner-profiles-v2';
type StorageStatus =
  | 'Saved in this browser'
  | 'Browser storage could not be read'
  | 'Storage unavailable. Changes are temporary.';
const collections = [
  'transactions',
  'budgets',
  'bills',
  'subscriptions',
  'debts',
  'goals',
  'assets',
] as const;
const validMonth = (value: string) => /^(?!0)\d{4}-(0[1-9]|1[0-2])$/.test(value);

function requireData(value: unknown): PlannerState {
  const data = value as PlannerState;
  if (!data || !validMonth(data.month) || !isCurrency(data.settings?.currency) ||
      !isLanguage(data.settings?.language) || !Array.isArray(data.weeks) ||
      !data.paidBills || typeof data.paidBills !== 'object' ||
      !collections.every(key => Array.isArray(data[key]))) throw new Error('Invalid profile data');
  if (data.customCategories !== undefined && (!Array.isArray(data.customCategories) ||
      data.customCategories.some(name => typeof name !== 'string' || !name.trim() || name.length > 100))) {
    throw new Error('Invalid transaction categories');
  }
  if (data.challengeAmounts !== undefined && (!Array.isArray(data.challengeAmounts) || data.challengeAmounts.length !== 52 ||
      data.challengeAmounts.some(value => !Number.isSafeInteger(value) || value < 0))) throw new Error('Invalid challenge amounts');
  for (const key of [...collections, 'paychecks'] as const) {
    const rows = data[key];
    if (!Array.isArray(rows)) throw new Error('Invalid profile collection: ' + key);
    for (const record of rows) {
      if (!record || typeof record.id !== 'string' || typeof record.name !== 'string') throw new Error('Invalid record');
      for (const field of ['amount', 'target', 'essentials', 'savings', 'other', 'day'] as const) {
        if (field in record && (!Number.isSafeInteger(record[field as keyof typeof record]) || Number(record[field as keyof typeof record]) < 0))
          throw new Error('Invalid amount or count');
      }
      if ('linked' in record && record.linked !== undefined &&
          (!record.linked || typeof record.linked.source !== 'string' || typeof record.linked.record !== 'string'))
        throw new Error('Invalid transaction link');
      if ('deadline' in record && record.deadline && (typeof record.deadline !== 'string' || !validMonth(record.deadline)))
        throw new Error('Invalid target month');
      if ('date' in record && (typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ||
          !Number.isFinite(Date.parse(record.date)))) throw new Error('Invalid date');
    }
  }
  const { meals: _meals, groceries: _groceries, ...active } = data as PlannerState & { meals?: unknown; groceries?: unknown };
  return { ...active, transactions: active.transactions.filter(row =>
    row.linked?.source !== 'meals' && row.linked?.source !== 'groceries') };
}

function makeProfile(options: NewProfile): Profile {
  const data = demoData();
  if (!options.demo) {
    Object.assign(data, Object.fromEntries([...collections, 'paychecks'].map(key => [key, []])));
    data.weeks = [];
    data.paidBills = {};
  }
  data.settings.currency = options.currency;
  return { id: uid(), name: options.name, type: options.type, country: options.country,
    region: options.region, colors: defaultColors(), records: {}, data };
}

function readWorkspace(value: unknown): Workspace {
  const candidate = value as Workspace;
  if (candidate?.format !== 'budget-profiles-v2' || !Array.isArray(candidate.profiles) || !candidate.profiles.length)
    throw new Error('Invalid backup format');
  const ids = new Set();
  for (const p of candidate.profiles) {
    if (!p || typeof p.id !== 'string' || ids.has(p.id) || typeof p.name !== 'string' ||
        !profileTypes.includes(p.type) || typeof p.country !== 'string' || typeof p.region !== 'string')
      throw new Error('Invalid profile');
    ids.add(p.id);
    p.data = requireData(p.data);
    const c = p.colors;
    if (!c || ![c.primary, c.accent, c.background].every(hex) || !c.sections ||
        !Object.values(c.sections).every(hex)) throw new Error('Invalid color values');
    if (!p.records || Object.values(p.records).some(rows => !Array.isArray(rows) || rows.some(row =>
        !row || typeof row.id !== 'string' || typeof row.title !== 'string' || typeof row.date !== 'string' ||
        typeof row.notes !== 'string' || typeof row.status !== 'string' || !Number.isSafeInteger(row.amount) || row.amount < 0)))
      throw new Error('Invalid preset records');
  }
  return candidate;
}

function load() {
  let status: StorageStatus = 'Saved in this browser';
  const demo = makeProfile({name: 'Demo', type: 'Personal', country: 'US', region: '', currency: 'USD', demo: true});
  let all: Workspace = { format: 'budget-profiles-v2', active: demo.id, profiles: [demo], onboarded: false };
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      all = readWorkspace(JSON.parse(saved));
      const canonical = JSON.stringify(all);
      if (canonical !== saved) {
        try { localStorage.setItem(storageKey, canonical); }
        catch { status = 'Storage unavailable. Changes are temporary.'; }
      }
    } else {
      const old = localStorage.getItem(legacyKey);
      if (old) {
        const legacy = JSON.parse(old) as Omit<PlannerState, 'settings'> & { settings?: Partial<PlannerState['settings']> };
        demo.data = requireData({ ...legacy, paychecks: legacy.paychecks ?? [],
          settings: { language: 'en', billLeadDays: 7, ...legacy.settings, currency: 'USD' } });
        demo.name = 'Existing profile';
        all.onboarded = true;
      }
      localStorage.setItem(storageKey, JSON.stringify(all));
    }
  } catch {
    status = 'Browser storage could not be read';
  }
  return { all, status };
}

let { all: workspace, status: initialStatus } = load();
const listeners = new Set<() => void>();
function view(status: StorageStatus) {
  const profile = workspace.profiles.find(p => p.id === workspace.active) ?? workspace.profiles[0];
  return { data: profile.data, profile, workspace, status };
}
let snapshot = view(initialStatus);

function publish() {
  let status: StorageStatus = 'Saved in this browser';
  try {
    localStorage.setItem(storageKey, JSON.stringify(workspace));
  } catch {
    status = 'Storage unavailable. Changes are temporary.';
  }
  snapshot = view(status);
  listeners.forEach(listener => listener());
}

function updateProfile(change: Partial<Profile>) {
  workspace = { ...workspace, profiles: workspace.profiles.map(p => p.id === snapshot.profile.id ? { ...p, ...change } : p) };
  publish();
}
function commit(data: PlannerState) { updateProfile({ data }); }

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const storageStatus = () => snapshot.status;

export function usePlanner() {
  return useSyncExternalStore(subscribe, () => snapshot);
}

export const planner = {
  finishSetup() { workspace = { ...workspace, onboarded: true }; publish(); },
  switchProfile(id: string) {
    if (workspace.profiles.some(p => p.id === id)) { workspace = { ...workspace, active: id }; publish(); }
  },
  createProfile(options: NewProfile) {
    const profile = makeProfile(options);
    profile.data.settings.language = snapshot.data.settings.language;
    workspace = { ...workspace, active: profile.id, profiles: [...workspace.profiles, profile] };
    publish();
  },
  updateProfile,
  savePreset(section: string, rows: Profile['records'][string]) {
    const { profile, data } = snapshot;
    const previous = profile.records[section] ?? [];
    let transactions = data.transactions;
    const source = 'preset/' + section;
    for (const row of previous) if (!rows.some(item => item.id === row.id)) transactions = updateLink(transactions, source, row.id);
    for (const row of rows) transactions = updateLink(
      transactions, source, row.id, presetDetails(section, row), !previous.some(item => item.id === row.id),
    );
    updateProfile({ records: { ...profile.records, [section]: rows }, data: { ...data, transactions } });
  },
  adjustTarget(key: 'goals' | 'debts', id: string, amount: number) {
    const { data } = snapshot;
    const record = data[key].find(row => row.id === id);
    if (!record || amount <= 0 || (key === 'debts' && amount > record.amount)) return;
    const nextAmount = record.amount + (key === 'goals' ? amount : -amount);
    commit({ ...data, [key]: data[key].map(row => row.id === id ? { ...row, amount: nextAmount } : row),
      transactions: updateLink(data.transactions, key + '-activity', uid(), {
        name: record.name, amount, date: data.month + '-01', type: 'Expense',
        category: key === 'goals' ? 'Savings contribution' : 'Debt payment',
      }, true) });
  },
  addCategory(name: string) {
    const { data } = snapshot;
    commit({ ...data, customCategories: [...(data.customCategories ?? []), name] });
  },
  exportWorkspace() { return JSON.stringify(workspace, null, 2); },
  importWorkspace(text: string) {
    const raw = JSON.parse(text);
    let copies: Profile[];
    if (raw?.format === 'budget-profiles-v2') {
      copies = readWorkspace(raw).profiles.map(profile => ({ ...profile, id: uid() }));
    } else {
      const legacy = requireData({ ...raw, paychecks: raw?.paychecks ?? [],
        settings: { language: 'en', billLeadDays: 7, ...raw?.settings, currency: 'USD' } });
      const profile = makeProfile({ name: 'Imported planner', type: 'Personal', country: 'US', region: '', currency: 'USD' });
      copies = [{ ...profile, data: legacy }];
    }
    workspace = { ...workspace, onboarded: true, profiles: [...workspace.profiles, ...copies], active: copies[0].id };
    publish();
    return copies.length;
  },
  importTransactions(rows: PlannerState['transactions']) {
    const { data } = snapshot;
    commit({ ...data, transactions: [...data.transactions, ...rows.map(row => ({ ...row, id: uid() }))] });
  },

  save<K extends Collection>(key: K, record: RecordOf<K>) {
    const { data } = snapshot;
    const rows = data[key] as RecordOf<K>[];
    const previous = rows.find((row) => row.id === record.id);
    if (previous && key === 'transactions' && (previous as PlannerState['transactions'][number]).linked) return;
    const row = previous ? record : { ...record, id: uid() };
    const next = { ...data, [key]: previous ? rows.map(item => item.id === row.id ? row : item) : [...rows, row] };
    const details = sectionDetails(data, key, row);
    if (details) {
      const linked = data.transactions.find(tx => tx.linked?.source === key && tx.linked.record === row.id);
      if (linked && (key === 'goals' || key === 'debts') && previous && 'amount' in previous) {
        details.amount = Math.max(0, linked.amount + details.amount - previous.amount);
      }
      next.transactions = updateLink(data.transactions, key, row.id, details, !previous);
    }
    if (key === 'budgets' && previous?.name !== record.name && previous && 'month' in previous) {
      next.transactions = data.transactions.map((entry) =>
        entry.type === 'Expense' && entry.date.startsWith(previous.month) && categoryOf(entry) === previous.name
          ? { ...entry, category: record.name }
          : entry,
      );
    }
    commit(next);
  },
  remove<K extends Collection>(key: K, id: string) {
    const { data } = snapshot;
    if (key === 'transactions' && data.transactions.find(row => row.id === id)?.linked) return;
    if (key === 'transactions') {
      commit({ ...data, transactions: data.transactions.filter(row => row.id !== id) });
      return;
    }
    const paidBills = key === 'bills' ? Object.fromEntries(Object.entries(data.paidBills).filter(([value]) => !value.endsWith('/' + id))) : data.paidBills;
    commit({ ...data, paidBills, [key]: (data[key] as RecordOf<K>[]).filter(row => row.id !== id),
      transactions: updateLink(data.transactions, key, id) });
  },
  toggleBill(id: string, month: string) {
    const { data } = snapshot;
    const key = billKey(id, month);
    const paid = !data.paidBills[key];
    const bill = data.bills.find(row => row.id === id);
    const included = data.transactions.some(row => row.linked?.source === 'bills' && row.linked.record === id && row.date.startsWith(month));
    const transaction = paid && bill && !included ? {
      name: bill.name, date: dueDate(bill.day, month), amount: bill.amount, type: 'Expense' as const, category: 'Bills',
    } : undefined;
    commit({ ...data, paidBills: { ...data.paidBills, [key]: paid },
      transactions: updateLink(data.transactions, 'bill-payment', key, transaction, true) });
  },
  toggleWeek(week: number) {
    const { data } = snapshot;
    if (!challengeWeeks.includes(week)) return;
    const weeks = data.weeks.includes(week) ? data.weeks.filter((value) => value !== week) : [...data.weeks, week];
    commit({ ...data, weeks, transactions: updateLink(data.transactions, 'challenge', String(week),
      weeks.includes(week) ? { name: 'Savings challenge · ' + week, date: data.month + '-01', amount: weekAmount(week, data),
        category: 'Savings contribution', type: 'Expense' } : undefined, true) });
  },
  setMonth(month: string) {
    if (validMonth(month)) commit({ ...snapshot.data, month });
  },
  convertCurrency(currency: Currency, from: Currency, rate: number) {
    const { profile, data } = snapshot;
    if (data.settings.currency !== from || currency === from || !Number.isFinite(rate) || rate <= 0) return;
    const { next, money } = convertData(data, rate);
    next.transactions = next.transactions.map(tx => {
      if (tx.linked?.source === 'paychecks') {
        const item = next.paychecks.find(row => row.id === tx.linked?.record);
        if (item) return { ...tx, amount: item.amount };
      }
      return tx;
    });
    const records = Object.fromEntries(Object.entries(profile.records).map(([key, rows]) =>
      [key, rows.map(row => ({ ...row, amount: money(row.amount) }))]));
    updateProfile({ records, data: { ...next, settings: { ...data.settings, currency } } });
  },
  setLanguage(language: Language) {
    const { data } = snapshot;
    commit({ ...data, settings: { ...data.settings, language } });
  },
  setLeadDays(billLeadDays: number) {
    const { data } = snapshot;
    if (Number.isInteger(billLeadDays) && billLeadDays >= 1 && billLeadDays <= 30) {
      commit({ ...data, settings: { ...data.settings, billLeadDays } });
    }
  },
  reset() {
    this.createProfile({ name: 'Demo', type: 'Personal', country: 'US', region: '', currency: 'USD', demo: true });
  },
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey) return;
    const loaded = load();
    workspace = loaded.all;
    snapshot = view(loaded.status);
    listeners.forEach((listener) => listener());
  });
}
