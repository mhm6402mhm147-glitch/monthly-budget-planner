import { useSyncExternalStore } from 'react';
import { isCurrency, type Currency } from '../utils/currency';
import { demoData } from '../data/demoData';
import { isLanguage, type Language } from '../i18n/translations';
import type { Collection, PlannerState, RecordOf } from '../types';
import { billKey, categoryOf, challengeWeeks } from '../utils/calculations';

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
  'meals',
  'groceries',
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
  for (const key of [...collections, 'paychecks'] as const) {
    const rows = data[key];
    if (!Array.isArray(rows)) throw new Error('Invalid profile collection: ' + key);
    for (const record of rows) {
      if (!record || typeof record.id !== 'string' || typeof record.name !== 'string') throw new Error('Invalid record');
      for (const field of ['amount', 'target', 'essentials', 'savings', 'other', 'qty', 'day'] as const) {
        if (field in record && (!Number.isSafeInteger(record[field as keyof typeof record]) || Number(record[field as keyof typeof record]) < 0))
          throw new Error('Invalid amount or count');
      }
      if ('date' in record && (typeof record.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ||
          !Number.isFinite(Date.parse(record.date)))) throw new Error('Invalid date');
    }
  }
  return data;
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
    requireData(p.data);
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
    if (saved) all = readWorkspace(JSON.parse(saved));
    else {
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

export function usePlanner() {
  return useSyncExternalStore(subscribe, () => snapshot);
}

function changeRecords<K extends Collection>(key: K, transform: (rows: RecordOf<K>[]) => RecordOf<K>[]) {
  const { data } = snapshot;
  commit({ ...data, [key]: transform(data[key] as RecordOf<K>[]) });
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
    const next = {
      ...data,
      [key]: previous
        ? rows.map((row) => (row.id === record.id ? record : row))
        : [
            ...rows,
            {
              ...record,
              id: globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2),
            },
          ],
    };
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
    if (key === 'bills') {
      const { data } = snapshot;
      const paidBills = Object.fromEntries(Object.entries(data.paidBills).filter(([key]) => !key.endsWith('/' + id)));
      commit({ ...data, paidBills, bills: data.bills.filter((bill) => bill.id !== id) });
    } else changeRecords(key, (rows) => rows.filter((row) => row.id !== id));
  },
  toggleBill(id: string, month: string) {
    const { data } = snapshot;
    const key = billKey(id, month);
    commit({ ...data, paidBills: { ...data.paidBills, [key]: !data.paidBills[key] } });
  },
  toggleWeek(week: number) {
    const { data } = snapshot;
    if (!challengeWeeks.includes(week)) return;
    const weeks = data.weeks.includes(week) ? data.weeks.filter((value) => value !== week) : [...data.weeks, week];
    commit({ ...data, weeks });
  },
  setMonth(month: string) {
    if (validMonth(month)) commit({ ...snapshot.data, month });
  },
  setCurrency(currency: Currency) {
    const { data } = snapshot;
    commit({ ...data, settings: { ...data.settings, currency } });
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
