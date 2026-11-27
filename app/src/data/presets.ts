import type { ProfileData, PresetId, ProfileKind } from '../types'
import type { TKey } from '../i18n/translations'

/**
 * One-tap starter presets for new profiles.
 *
 * A preset seeds STRUCTURE — budget categories and limits, typical
 * bills and subscriptions, savings goals, and the challenge setup —
 * not a pile of fake transactions. New profiles start empty of
 * transactions; only the migrated default Personal profile keeps the
 * demo transactions. All amounts are example/seed figures in USD
 * (the profile's display currency converts them on screen).
 *
 * STRUCTURE NOTE (for the planned single-preset branch variants):
 * each preset is ONE self-contained seeder function below, collected
 * in PRESET_SEEDERS. A single-intent branch (e.g. Wedding only) is
 * derived by taking one seeder + the shared profile shell — no preset
 * logic lives anywhere else.
 *
 * The Wedding preset matches the project's Wedding Planner Sheets:
 * category totals sum to exactly $30,750 (Venue 8300, Catering 7100,
 * Photo & Video 4700, Attire 3400, Flowers & Decor 1700, Music 1500,
 * Other 1350, Rings 1000, Stationery 600, Hair & Beauty 400,
 * Transport 400, Guests 300).
 */

export interface PresetInfo {
  id: PresetId
  kind: ProfileKind
  labelKey: TKey
  descKey: TKey
}

export const PRESETS: PresetInfo[] = [
  { id: 'personal', kind: 'personal', labelKey: 'presetPersonal', descKey: 'presetPersonalDesc' },
  { id: 'family', kind: 'family', labelKey: 'presetFamily', descKey: 'presetFamilyDesc' },
  { id: 'organization', kind: 'organization', labelKey: 'presetOrganization', descKey: 'presetOrganizationDesc' },
  { id: 'wedding', kind: 'family', labelKey: 'presetWedding', descKey: 'presetWeddingDesc' },
  { id: 'yearly-saving', kind: 'personal', labelKey: 'presetYearlySaving', descKey: 'presetYearlySavingDesc' },
  { id: 'goal-saving', kind: 'personal', labelKey: 'presetGoalSaving', descKey: 'presetGoalSavingDesc' },
  { id: 'blank', kind: 'custom', labelKey: 'presetBlank', descKey: 'presetBlankDesc' },
]

export function isPresetId(value: unknown): value is PresetId {
  return typeof value === 'string' && PRESETS.some((p) => p.id === value)
}

export function presetKind(preset: PresetId): ProfileKind {
  return PRESETS.find((p) => p.id === preset)?.kind ?? 'custom'
}

export function isProfileKind(value: unknown): value is ProfileKind {
  return value === 'personal' || value === 'family' || value === 'organization' || value === 'custom'
}

function challenge(done: number): ProfileData['challengeWeeks'] {
  // 52-week challenge: week n saves $n; 1+2+…+52 = $1,378.
  return Array.from({ length: 52 }, (_, i) => ({
    week: i + 1,
    amount: i + 1,
    done: i < done,
  }))
}

function base(): ProfileData {
  return {
    month: '2026-11',
    transactions: [],
    recurringRules: [],
    previousYear: { year: 2025, months: [] },
    budgets: [],
    bills: [],
    subscriptions: [],
    debts: [],
    goals: [],
    assets: [],
    meals: [],
    groceries: [],
    challengeWeeks: challenge(0),
  }
}

/**
 * One preset = one self-contained seeder below. Each returns a fresh
 * ProfileData for a new profile from that preset. `seedPreset` is a
 * thin lookup over PRESET_SEEDERS; nothing else in the app knows how
 * a preset is built, so a single-preset branch takes one seeder.
 *
 * Personal mirrors the current default setup (same budgets, bills,
 * subscriptions, debts, goals and assets as the demo seed, challenge
 * 20 weeks done) but with no transactions — the demo transactions
 * stay only with the migrated default profile.
 */
function seedPersonal(demo: ProfileData): ProfileData {
  return {
    ...base(),
    budgets: demo.budgets,
    bills: demo.bills,
    subscriptions: demo.subscriptions,
    debts: demo.debts,
    goals: demo.goals,
    assets: demo.assets,
    challengeWeeks: challenge(20),
  }
}

function seedFamily(): ProfileData {
  return {
    ...base(),
    budgets: [
      { id: 'b-1', name: 'Rent/Mortgage', amount: 1200 },
      { id: 'b-2', name: 'Groceries', amount: 600 },
      { id: 'b-3', name: 'Utilities', amount: 250 },
      { id: 'b-4', name: 'Transport', amount: 250 },
      { id: 'b-5', name: 'Kids & School', amount: 300 },
      { id: 'b-6', name: 'Health', amount: 200 },
      { id: 'b-7', name: 'Entertainment', amount: 150 },
      { id: 'b-8', name: 'Dining', amount: 200 },
    ],
    bills: [
      { id: 'bill-1', name: 'Rent/Mortgage', amount: 1200, dueDay: 1, category: 'Rent/Mortgage', paid: false },
      { id: 'bill-2', name: 'Electricity', amount: 120, dueDay: 12, category: 'Utilities', paid: false },
      { id: 'bill-3', name: 'Water', amount: 60, dueDay: 15, category: 'Utilities', paid: false },
      { id: 'bill-4', name: 'Internet', amount: 70, dueDay: 10, category: 'Utilities', paid: false },
      { id: 'bill-5', name: 'Phone', amount: 90, dueDay: 18, category: 'Utilities', paid: false },
    ],
    subscriptions: [
      { id: 'sub-1', name: 'Internet', amount: 70, cycle: 'Monthly', category: 'Utilities' },
      { id: 'sub-2', name: 'Phone plan', amount: 90, cycle: 'Monthly', category: 'Utilities' },
      { id: 'sub-3', name: 'Streaming', amount: 25, cycle: 'Monthly', category: 'Entertainment' },
    ],
    goals: [
      { id: 'goal-1', name: 'Family emergency fund', saved: 0, target: 6000 },
      { id: 'goal-2', name: 'Kids education', saved: 0, target: 10000 },
      { id: 'goal-3', name: 'Family vacation', saved: 0, target: 3000 },
    ],
  }
}

function seedOrganization(): ProfileData {
  return {
    ...base(),
    budgets: [
      { id: 'b-1', name: 'Rent', amount: 1200 },
      { id: 'b-2', name: 'Payroll', amount: 3000 },
      { id: 'b-3', name: 'Supplies', amount: 500 },
      { id: 'b-4', name: 'Marketing', amount: 400 },
      { id: 'b-5', name: 'Tax', amount: 800 },
      { id: 'b-6', name: 'Software', amount: 250 },
    ],
    bills: [
      { id: 'bill-1', name: 'Office rent', amount: 1200, dueDay: 1, category: 'Rent', paid: false },
      { id: 'bill-2', name: 'Software suite', amount: 250, dueDay: 5, category: 'Software', paid: false },
    ],
    subscriptions: [
      { id: 'sub-1', name: 'Accounting software', amount: 49, cycle: 'Monthly', category: 'Software' },
      { id: 'sub-2', name: 'Cloud storage', amount: 20, cycle: 'Monthly', category: 'Software' },
    ],
    goals: [
      { id: 'goal-1', name: 'Tax reserve', saved: 0, target: 6000 },
      { id: 'goal-2', name: 'Business emergency fund', saved: 0, target: 5000 },
    ],
  }
}

function seedWedding(): ProfileData {
  // Category budgets match the Wedding Planner Sheets exactly.
  return {
    ...base(),
    budgets: [
      { id: 'b-1', name: 'Venue', amount: 8300 },
      { id: 'b-2', name: 'Catering', amount: 7100 },
      { id: 'b-3', name: 'Photo & Video', amount: 4700 },
      { id: 'b-4', name: 'Attire', amount: 3400 },
      { id: 'b-5', name: 'Flowers & Decor', amount: 1700 },
      { id: 'b-6', name: 'Music', amount: 1500 },
      { id: 'b-7', name: 'Other', amount: 1350 },
      { id: 'b-8', name: 'Rings', amount: 1000 },
      { id: 'b-9', name: 'Stationery', amount: 600 },
      { id: 'b-10', name: 'Hair & Beauty', amount: 400 },
      { id: 'b-11', name: 'Transport', amount: 400 },
      { id: 'b-12', name: 'Guests', amount: 300 },
    ],
    bills: [
      { id: 'bill-1', name: 'Monthly wedding savings', amount: 1500, dueDay: 1, category: 'Other', paid: false },
    ],
    goals: [
      { id: 'goal-1', name: 'Wedding fund', saved: 0, target: 30750 },
    ],
  }
}

function seedYearlySaving(): ProfileData {
  return {
    ...base(),
    budgets: [
      { id: 'b-1', name: 'Savings', amount: 150 },
      { id: 'b-2', name: 'Groceries', amount: 400 },
      { id: 'b-3', name: 'Transport', amount: 200 },
      { id: 'b-4', name: 'Utilities', amount: 200 },
      { id: 'b-5', name: 'Personal', amount: 150 },
    ],
    bills: [
      { id: 'bill-1', name: 'Savings auto-transfer', amount: 115, dueDay: 1, category: 'Savings', paid: false },
    ],
    goals: [
      { id: 'goal-1', name: '52-week challenge fund', saved: 0, target: 1378 },
      { id: 'goal-2', name: 'Holiday fund', saved: 0, target: 1000 },
      { id: 'goal-3', name: 'Emergency fund', saved: 0, target: 5000 },
    ],
  }
}

function seedGoalSaving(): ProfileData {
  return {
    ...base(),
    budgets: [
      { id: 'b-1', name: 'Goal savings', amount: 300 },
      { id: 'b-2', name: 'Groceries', amount: 300 },
      { id: 'b-3', name: 'Transport', amount: 150 },
    ],
    bills: [
      { id: 'bill-1', name: 'Goal contribution', amount: 300, dueDay: 1, category: 'Goal savings', paid: false },
    ],
    goals: [
      { id: 'goal-1', name: 'New car fund', saved: 0, target: 8000 },
    ],
  }
}

function seedBlank(): ProfileData {
  return base()
}

/** One preset = one seeder. A single-preset branch takes one entry. */
export const PRESET_SEEDERS: Record<PresetId, (demo: ProfileData) => ProfileData> = {
  personal: seedPersonal,
  family: () => seedFamily(),
  organization: () => seedOrganization(),
  wedding: () => seedWedding(),
  'yearly-saving': () => seedYearlySaving(),
  'goal-saving': () => seedGoalSaving(),
  blank: () => seedBlank(),
}

/** Seed data for a new profile from a preset. */
export function seedPreset(preset: PresetId, demo: ProfileData): ProfileData {
  return PRESET_SEEDERS[preset](demo)
}
